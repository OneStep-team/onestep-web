/*
 * 한걸음 마을 3D 장면 (onestep-3d-test 9ebcaa8 의 서비스 빌드에서 옮김).
 * 실험실 전용 기능(격자, 충돌 표시, 가까이 보기, 블록아웃·원본 비교, 성능 측정)은 뺐다.
 * - 걷기: 3인칭 원근 카메라 (Walk.ts)
 * - 지도: 위에서 내려다보는 직교 카메라 + OrbitControls
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { contactMap, softenColors, villageLight } from './Daylight'
import { createEnvironment } from './Environment'
import { disposeMesh, loadModels, names, type Model } from './Models'
import { createClouds } from './Clouds'
import { createIsland } from './Island'
import { createNpcs, NPCS, TALK_DISTANCE } from './Npcs'
import { finishTerrain } from './Surfaces'
import { createTerrain, MAP_METRES, metresPerUnit } from './Terrain'
import { createVillage } from './Village'
import { createVisibility } from './Visibility'
import { createWalk } from './Walk'
import { loadCascades, loadRiver, loadSea } from './Waterways'

/** 불러올 GLB 수: 마을 모델 + 폭포·강·해변 */
export const ASSET_COUNT = names.length + 3

/** 화면 위 NPC 이름표 자리와 주인공과의 거리 */
export interface NpcScreenState {
  modelKey: string
  /** 캔버스 기준 px. 화면 밖이거나 카메라 뒤면 visible=false */
  x: number
  y: number
  visible: boolean
  /** 주인공과의 거리 (m) */
  distance: number
  /** 대화할 만큼 가까운지 */
  near: boolean
}

export { NPCS }

export interface WorldOptions {
  canvas: HTMLCanvasElement
  /** 화면 조이스틱 (터치 이동) */
  stick: HTMLElement
  /** GLB 하나를 받을 때마다 부른다 (로딩 진행 표시) */
  onAssetLoaded?: () => void
  /** 그릴 때마다 NPC 이름표 자리를 알려 준다 */
  onNpcs?: (states: NpcScreenState[]) => void
}

export function createWorld({ canvas, stick, onAssetLoaded, onNpcs }: WorldOptions) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  const scene = new THREE.Scene()
  const { terrain, ground } = createTerrain()
  // 섬 옆벽·밑동. 흙 무늬를 받으면 다시 그린다
  const island = createIsland(() => render())
  terrain.add(island.island)
  const sky = createClouds()
  const { sun, haze } = villageLight(scene, renderer)
  const { village, collision, slots, fallback, surfaces } = createVillage()
  const disposeSurfaces = finishTerrain(ground, surfaces)
  const contacts = contactMap(slots, ground, surfaces)
  const map = new THREE.Group()
  map.scale.setScalar(metresPerUnit)
  map.add(terrain, village, sky.clouds)
  const npcs = createNpcs(collision, () => render())
  map.add(npcs.group)
  scene.add(map)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400)
  const controls = new OrbitControls(camera, canvas)
  let walking = true
  controls.enabled = false
  controls.maxPolarAngle = Math.PI * 0.46
  controls.minZoom = 0.6
  controls.maxZoom = 26
  controls.screenSpacePanning = false
  controls.zoomToCursor = true

  const walk = createWalk(canvas, stick, render, collision)
  map.add(walk.player)

  let visibility: ReturnType<typeof createVisibility> | undefined
  const sight = { value: 0 }
  let lastDraw = 0

  const head = new THREE.Vector3()
  function reportNpcs(view: THREE.Camera) {
    if (!onNpcs) {
      return
    }
    const { clientWidth: w, clientHeight: h } = canvas
    const distances = npcs.distances(walk.player.position)
    onNpcs(
      NPCS.map((npc, i) => {
        const point = npcs.headOf(i, head)
        const distance = distances[i] ?? Infinity
        if (!point) {
          return { modelKey: npc.modelKey, x: 0, y: 0, visible: false, distance, near: false }
        }
        point.project(view)
        const visible =
          point.z < 1 &&
          Math.abs(point.x) < 1.1 &&
          Math.abs(point.y) < 1.1 &&
          (!walking || distance < 40)
        return {
          modelKey: npc.modelKey,
          x: ((point.x + 1) / 2) * w,
          y: ((1 - point.y) / 2) * h,
          visible,
          distance,
          near: walking && distance <= TALK_DISTANCE,
        }
      }),
    )
  }

  function paint(view: THREE.Camera) {
    sight.value = walking ? walk.sightDistance.value : 0
    // 그림자 지도를 다시 그리는 프레임은 모든 모델이 보여야 한다
    if (visibility && !renderer.shadowMap.needsUpdate) {
      visibility.draw(view, () => renderer.render(scene, view))
    } else {
      visibility?.restore()
      renderer.render(scene, view)
    }
    reportNpcs(view)
  }

  function render() {
    lastDraw = performance.now()
    scene.fog = walking ? haze : null
    paint(walking ? walk.camera : camera)
  }

  // 화면을 돌리거나 크기를 바꿔도 사용자가 조절한 상대 확대 비율을 유지한다
  function fittedZoom() {
    // 비스듬히 내려다본 섬(마을 + 아래 흙덩이)은 세로가 가로보다 조금 길다
    return Math.min(camera.right * 2 * 0.9, camera.top * 2 * 0.86) / MAP_METRES
  }

  function resetOverview() {
    controls.target.set(0, -10 * metresPerUnit, 0)
    camera.position.set(0, 64 * metresPerUnit, 128 * metresPerUnit)
    camera.zoom = fittedZoom()
    camera.updateProjectionMatrix()
    controls.update()
    render()
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) {
      return
    }
    const relativeZoom = camera.zoom / fittedZoom()
    const units = MAP_METRES / Math.min(w * 0.88, Math.max(h * 0.5, h - 175))
    camera.right = (w * units) / 2
    camera.left = -camera.right
    camera.top = (h * units) / 2
    camera.bottom = -camera.top
    camera.zoom = THREE.MathUtils.clamp(
      relativeZoom * fittedZoom(),
      controls.minZoom,
      controls.maxZoom,
    )
    camera.updateProjectionMatrix()
    walk.resize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    render()
  }

  const environment = createEnvironment(map, surfaces.get('river')!.material, () => {
    // 이동과 카메라 조작은 이미 바로 그리므로 겹치지 않게 한다
    npcs.animate(performance.now() / 1000)
    if (performance.now() - lastDraw > 18) {
      paint(walking ? walk.camera : camera)
    }
  })
  softenColors(terrain)
  // 땅, 길, 광장은 캐릭터 아래에서 늘 불투명해야 한다
  const obstacles = new Set<THREE.Object3D>(fallback.values())
  obstacles.add(surfaces.get('cliff')!)
  for (const child of village.children) {
    softenColors(child, obstacles.has(child) ? sight : undefined)
  }
  softenColors(walk.player)
  walk.enable(true)
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  controls.addEventListener('change', render)

  let disposed = false
  let loaded = new Map<Model, THREE.Object3D>()

  // GLB 를 받기 전에는 기본 도형(블록아웃)을 보여 주고, 받으면 바꿔 끼운다
  function showModels() {
    environment.setModels(true)
    for (const [name, mesh] of loaded) {
      const placeholder = fallback.get(name)
      if (placeholder) {
        village.remove(placeholder)
      }
      village.add(mesh)
    }
    renderer.shadowMap.needsUpdate = true
    render()
  }

  function counted<T>(promise: Promise<T>) {
    return promise.finally(() => onAssetLoaded?.())
  }

  async function prepareWater() {
    const groups = await Promise.all([
      counted(loadCascades()),
      counted(loadRiver()),
      counted(loadSea()),
    ])
    if (disposed) {
      for (const group of groups) {
        if (group) {
          disposeMesh(group)
        }
      }
      return
    }
    const version = environment.prepareWater(...groups)
    if (groups[0]) {
      softenColors(groups[0])
    }
    return version
  }

  /** 모든 GLB 를 받으면 끝난다. 받은 모델 이름 목록을 돌려준다 (화면을 떠났으면 null) */
  const ready = Promise.all([loadModels(slots, onAssetLoaded), prepareWater()]).then(
    ([result, water]) => {
      if (disposed || !water) {
        result.forEach(disposeMesh)
        return null
      }
      loaded = result
      environment.bind(loaded)
      water.activate()
      loaded.forEach((root) => softenColors(root, sight))
      showModels()
      visibility = createVisibility(loaded.values())
      return { models: [...loaded.keys()], waterComplete: water.complete }
    },
  )

  return {
    ready,
    /** 물결·바람 등 환경 움직임 (동작 줄이기 설정이면 끈다) */
    setMotion: environment.setEnabled,
    /** 걷기 시점이면 카메라만, 지도면 전경으로 되돌린다 */
    reset() {
      if (walking) {
        walk.reset()
      } else {
        resetOverview()
      }
    },
    /** true: 걷기, false: 지도(마을 전경) */
    setWalking(value: boolean) {
      walking = value
      controls.enabled = !value
      walk.enable(value)
      if (!value) {
        resetOverview()
      } else {
        render()
      }
    },
    dispose() {
      disposed = true
      environment.dispose()
      disposeSurfaces()
      island.dispose()
      npcs.dispose()
      sky.dispose()
      contacts.dispose()
      loaded.forEach((mesh) => {
        village.remove(mesh)
        disposeMesh(mesh)
      })
      fallback.forEach((mesh) => {
        village.remove(mesh)
        disposeMesh(mesh)
      })
      walk.dispose()
      observer.disconnect()
      controls.removeEventListener('change', render)
      controls.dispose()
      sun.shadow.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose()
          object.material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}

export type VillageWorld = ReturnType<typeof createWorld>
