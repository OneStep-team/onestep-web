/*
 * 한걸음 마을 3D 장면 (onestep-3d-test 9ebcaa8 의 서비스 빌드에서 옮김).
 * 실험실 전용 기능(격자, 충돌 표시, 가까이 보기, 블록아웃·원본 비교, 성능 측정)은 뺐다.
 * - 걷기: 3인칭 원근 카메라 (Walk.ts)
 * - 지도: 위에서 내려다보는 직교 카메라 + OrbitControls
 */
import gsap from 'gsap'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { TimeOfDay, WeatherType } from '@/types/game'
import { applyAtmosphere, contactMap, softenColors, villageLight } from './Daylight'
import { createEnvironment } from './Environment'
import { disposeMesh, loadModels, names, setLanternIntensity, type Model } from './Models'
import { createClouds } from './Clouds'
import { createIsland } from './Island'
import { createNpcs, DEFAULT_NPC_FRONT_DIR, NPCS, TALK_DISTANCE } from './Npcs'
import { finishTerrain } from './Surfaces'
import { createTerrain, MAP_METRES, metresPerUnit, unit } from './Terrain'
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

/** 지도에서 처음 크기보다 얼마나 더 멀리 볼 수 있는지 */
const MIN_RELATIVE_ZOOM = 0.8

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
  const sky = createClouds()
  const lights = villageLight(scene, renderer)
  const { sun, haze } = lights
  // 노을·밤에 광장·빵집·놀이터를 따뜻하게 밝히는 보조 등불 (그림자 없음)
  const warmLights = [
    new THREE.PointLight(0xffbe63, 0, 24, 1.4),
    new THREE.PointLight(0xffbe63, 0, 24, 1.4),
    new THREE.PointLight(0xffbe63, 0, 24, 1.4),
  ]
  warmLights[0]!.position.set(0, 3.0 * metresPerUnit, 0)
  warmLights[1]!.position.set(13.2 * metresPerUnit, 2.8 * metresPerUnit, 1.4 * metresPerUnit)
  warmLights[2]!.position.set(-12.5 * metresPerUnit, 2.8 * metresPerUnit, -0.5 * metresPerUnit)
  scene.add(...warmLights)

  let currentWeather: WeatherType = 'SUNNY'
  let currentTimeOfDay: TimeOfDay = 'DAY'
  const { village, collision, slots, fallback, surfaces } = createVillage()
  const disposeSurfaces = finishTerrain(ground, surfaces)
  const island = createIsland(ground)
  terrain.add(island.island)
  const contacts = contactMap(slots, ground, surfaces)
  const map = new THREE.Group()
  map.scale.setScalar(metresPerUnit)
  map.add(terrain, village, sky.clouds)
  const npcs = createNpcs(collision, () => render())
  map.add(npcs.group)
  scene.add(map)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 900)
  const controls = new OrbitControls(camera, canvas)
  let walking = true
  let mode: 'walk' | 'map' | 'dialogue' = 'walk'
  let motionEnabled = true
  let activeDialogueNpc: string | null = null
  let cameraTween: gsap.core.Timeline | null = null
  let dialogueMotionReady = false
  let savedWalkState: {
    position: THREE.Vector3
    target: THREE.Vector3
    fov: number
  } | null = null
  const dialogueEye = new THREE.Vector3()
  const dialogueLook = new THREE.Vector3()
  const driftPos = new THREE.Vector3()
  const driftRight = new THREE.Vector3()
  const forwardTmp = new THREE.Vector3()
  const upAxis = new THREE.Vector3(0, 1, 0)
  const npcWorldTmp = new THREE.Vector3()
  const playerWorldTmp = new THREE.Vector3()

  controls.enabled = false
  // 너무 눕히면 바다 끝이 보이므로 비스듬히 내려다보는 각도까지만 허용한다
  controls.maxPolarAngle = Math.PI * 0.33
  controls.maxZoom = 26
  controls.screenSpacePanning = false
  controls.zoomToCursor = true

  const walk = createWalk(canvas, stick, render, collision)
  map.add(walk.player)
  npcs.setAtmosphere(currentWeather, currentTimeOfDay)
  walk.setAtmosphere(currentWeather, currentTimeOfDay)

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
    npcs.face(view.position, mode === 'map')
    sky.clouds.visible = mode !== 'map'
    sight.value = mode === 'walk' ? walk.sightDistance.value : 0
    // 그림자 지도를 다시 그리는 프레임은 모든 모델이 보여야 한다
    if (visibility && !renderer.shadowMap.needsUpdate) {
      visibility.draw(view, () => renderer.render(scene, view))
    } else {
      visibility?.restore()
      renderer.render(scene, view)
    }
    if (mode !== 'dialogue') {
      reportNpcs(view)
    }
  }

  function render() {
    lastDraw = performance.now()
    const useFog = mode === 'walk' || mode === 'dialogue'
    scene.fog = useFog ? haze : null
    paint(useFog ? walk.camera : camera)
  }

  // 화면을 돌리거나 크기를 바꿔도 사용자가 조절한 상대 확대 비율을 유지한다
  function fittedZoom() {
    // 비스듬히 내려다본 섬(마을 + 둘레 해안)이 바다를 조금 남기고 화면에 꽉 찬다
    return Math.min((camera.right * 2) / 1.36, (camera.top * 2) / 1.24) / MAP_METRES
  }

  /** 지도를 끌어도 섬이 화면 밖으로 사라지지 않게 한다 */
  function moveOverview() {
    const { target } = controls
    const reach = 26 * metresPerUnit
    const x = THREE.MathUtils.clamp(target.x, -reach, reach)
    const z = THREE.MathUtils.clamp(target.z, -reach, reach)
    camera.position.x += x - target.x
    camera.position.z += z - target.z
    target.x = x
    target.z = z
    render()
  }

  function resetOverview() {
    controls.target.set(0, 0, 0)
    camera.position.set(0, 150 * metresPerUnit, 124.5 * metresPerUnit)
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
    const relativeZoom = camera.zoom / (controls.minZoom / MIN_RELATIVE_ZOOM)
    const units = MAP_METRES / Math.min(w * 0.88, Math.max(h * 0.5, h - 175))
    camera.right = (w * units) / 2
    camera.left = -camera.right
    camera.top = (h * units) / 2
    camera.bottom = -camera.top
    controls.minZoom = fittedZoom() * MIN_RELATIVE_ZOOM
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
    const t = performance.now() / 1000
    // 이동과 카메라 조작은 이미 바로 그리므로 겹치지 않게 한다
    npcs.animate(t, walk.player.position)
    walk.animate(t)
    if (mode === 'dialogue' && dialogueMotionReady && motionEnabled) {
      forwardTmp.subVectors(dialogueLook, dialogueEye).normalize()
      driftRight.crossVectors(forwardTmp, upAxis).normalize()
      driftPos
        .copy(dialogueEye)
        .addScaledVector(driftRight, Math.cos(t * 0.55) * 0.018)
      driftPos.y += Math.sin(t * 0.75) * 0.012
      walk.camera.position.copy(driftPos)
      walk.camera.lookAt(dialogueLook)
      paint(walk.camera)
      return
    }
    if (performance.now() - lastDraw > 18) {
      paint(mode === 'map' ? camera : walk.camera)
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
  controls.addEventListener('change', moveOverview)

  let disposed = false
  let loaded = new Map<Model, THREE.Object3D>()

  function applySceneAtmosphere(refreshShadow = false) {
    applyAtmosphere(lights, currentWeather, currentTimeOfDay)
    npcs.setAtmosphere(currentWeather, currentTimeOfDay)
    walk.setAtmosphere(currentWeather, currentTimeOfDay)

    const cloudyOrRainy = currentWeather === 'CLOUDY' || currentWeather === 'RAINY'
    if (currentTimeOfDay === 'NIGHT') {
      sky.setTint(0x526b9c, cloudyOrRainy ? 0.62 : 0.72)
      setLanternIntensity(loaded.get('streetlamp'), 2.8, 2.25)
      warmLights.forEach((light) => {
        light.intensity = 14
      })
    } else if (currentTimeOfDay === 'SUNSET') {
      sky.setTint(cloudyOrRainy ? 0xd8b2a8 : 0xffceb0, 0.95)
      setLanternIntensity(loaded.get('streetlamp'), 1.9, 1.45)
      warmLights.forEach((light) => {
        light.intensity = 5
      })
    } else {
      sky.setTint(cloudyOrRainy ? 0xe3eaf0 : 0xffffff, cloudyOrRainy ? 0.95 : 1.0)
      setLanternIntensity(loaded.get('streetlamp'), 0.9, 0.75)
      warmLights.forEach((light) => {
        light.intensity = 0
      })
    }

    if (refreshShadow) {
      renderer.shadowMap.needsUpdate = true
    }
    render()
  }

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
      applySceneAtmosphere(true)
      visibility = createVisibility(loaded.values())
      return { models: [...loaded.keys()], waterComplete: water.complete }
    },
  )

  function enterDialogue(modelKey: string, options?: { instant?: boolean }): Promise<void> {
    cameraTween?.kill()
    cameraTween = null
    dialogueMotionReady = false

    const npcPos = npcs.positionOf(modelKey, npcWorldTmp)
    if (!npcPos) {
      return Promise.resolve()
    }

    if (activeDialogueNpc && activeDialogueNpc !== modelKey) {
      npcs.setOpacity(activeDialogueNpc, 1)
    }

    playerWorldTmp.copy(walk.player.position).multiplyScalar(metresPerUnit)
    let dx = playerWorldTmp.x - npcPos.x
    let dz = playerWorldTmp.z - npcPos.z
    const flatDist = Math.hypot(dx, dz)

    const fallback = DEFAULT_NPC_FRONT_DIR[modelKey] ?? [0, 1]
    const usePreset = !!options?.instant || flatDist > 8 || flatDist < 0.05
    if (usePreset) {
      // 정해 둔 자리는 NPC 의 원래 자리 기준이라, 돌아다니던 NPC 를 먼저 돌려보낸다
      npcs.goHome(modelKey)
      npcs.positionOf(modelKey, npcPos)
      dx = fallback[0]
      dz = fallback[1]
      const len = Math.hypot(dx, dz) || 1
      dx /= len
      dz /= len
      const spawnDist = 2.1
      const pxUnits = (npcPos.x + dx * spawnDist) * unit
      const pzUnits = (npcPos.z + dz * spawnDist) * unit
      walk.setPlayerAt(pxUnits, pzUnits, Math.atan2(dx, dz))
      playerWorldTmp.copy(walk.player.position).multiplyScalar(metresPerUnit)
    } else {
      dx /= flatDist
      dz /= flatDist
    }

    const startSnap = walk.getCameraSnapshot()
    if (mode !== 'dialogue' || usePreset) {
      savedWalkState = {
        position: startSnap.position,
        target: startSnap.target,
        fov: startSnap.fov,
      }
    }

    const dist = usePreset ? 1.85 : THREE.MathUtils.clamp(flatDist, 1.55, 2.15)
    const endPos = new THREE.Vector3(
      npcPos.x + dx * dist,
      Math.max(playerWorldTmp.y, npcPos.y) + 1.02,
      npcPos.z + dz * dist,
    )
    const endLook = new THREE.Vector3(npcPos.x, npcPos.y + 0.9, npcPos.z)
    const endFov = 44

    mode = 'dialogue'
    activeDialogueNpc = modelKey
    controls.enabled = false
    walk.enable(false)
    walk.setDialogueLocked(true)

    const finishInstant = () => {
      walk.camera.position.copy(endPos)
      walk.camera.fov = endFov
      walk.setViewOffsetBlend(0)
      walk.camera.lookAt(endLook)
      walk.setPlayerOpacity(0)
      npcs.setOpacity(modelKey, 0)
      dialogueEye.copy(endPos)
      dialogueLook.copy(endLook)
      dialogueMotionReady = true
      render()
    }

    if (options?.instant || !motionEnabled) {
      finishInstant()
      return Promise.resolve()
    }

    const startPos = walk.camera.position.clone()
    const startLook = startSnap.target.clone()
    const startFov = walk.camera.fov
    const proxy = {
      px: startPos.x,
      py: startPos.y,
      pz: startPos.z,
      lx: startLook.x,
      ly: startLook.y,
      lz: startLook.z,
      fov: startFov,
      offsetBlend: 1,
      playerOp: 1,
      npcOp: 1,
    }
    const lookTmp = new THREE.Vector3()

    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onUpdate: () => {
          walk.camera.position.set(proxy.px, proxy.py, proxy.pz)
          walk.camera.fov = proxy.fov
          walk.setViewOffsetBlend(proxy.offsetBlend)
          lookTmp.set(proxy.lx, proxy.ly, proxy.lz)
          walk.camera.lookAt(lookTmp)
          walk.setPlayerOpacity(proxy.playerOp)
          npcs.setOpacity(modelKey, proxy.npcOp)
          render()
        },
        onComplete: () => {
          cameraTween = null
          dialogueEye.copy(endPos)
          dialogueLook.copy(endLook)
          dialogueMotionReady = true
          render()
          resolve()
        },
      })
      tl.to(proxy, { playerOp: 0, duration: 0.36, ease: 'power1.out' }, 0)
      tl.to(
        proxy,
        {
          px: endPos.x,
          py: endPos.y,
          pz: endPos.z,
          lx: endLook.x,
          ly: endLook.y,
          lz: endLook.z,
          fov: endFov,
          offsetBlend: 0,
          duration: 0.95,
          ease: 'power2.inOut',
        },
        0,
      )
      tl.to(proxy, { npcOp: 0, duration: 0.36, ease: 'power1.inOut' }, 0.56)
      cameraTween = tl
    })
  }

  function exitDialogue(options?: { instant?: boolean }): Promise<void> {
    cameraTween?.kill()
    cameraTween = null
    dialogueMotionReady = false

    const npcKey = activeDialogueNpc
    if (mode !== 'dialogue' && !npcKey) {
      return Promise.resolve()
    }

    const restoreSnap = savedWalkState ?? walk.getCameraSnapshot()
    const targetMode = walking ? 'walk' : 'map'

    const finishInstant = () => {
      if (npcKey) {
        npcs.setOpacity(npcKey, 1)
      }
      walk.setPlayerOpacity(1)
      activeDialogueNpc = null
      mode = targetMode
      walk.setDialogueLocked(false)
      controls.enabled = targetMode === 'map'
      walk.enable(targetMode === 'walk')
      if (targetMode === 'map') {
        resetOverview()
      } else {
        render()
      }
    }

    if (options?.instant || !motionEnabled) {
      finishInstant()
      return Promise.resolve()
    }

    const startPos = walk.camera.position.clone()
    const startLook = dialogueLook.clone()
    const startFov = walk.camera.fov
    const proxy = {
      px: startPos.x,
      py: startPos.y,
      pz: startPos.z,
      lx: startLook.x,
      ly: startLook.y,
      lz: startLook.z,
      fov: startFov,
      offsetBlend: 0,
      playerOp: 0,
      npcOp: 0,
    }
    const lookTmp = new THREE.Vector3()

    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onUpdate: () => {
          walk.camera.position.set(proxy.px, proxy.py, proxy.pz)
          walk.camera.fov = proxy.fov
          walk.setViewOffsetBlend(proxy.offsetBlend)
          lookTmp.set(proxy.lx, proxy.ly, proxy.lz)
          walk.camera.lookAt(lookTmp)
          walk.setPlayerOpacity(proxy.playerOp)
          if (npcKey) {
            npcs.setOpacity(npcKey, proxy.npcOp)
          }
          render()
        },
        onComplete: () => {
          cameraTween = null
          finishInstant()
          resolve()
        },
      })
      tl.to(proxy, { npcOp: 1, duration: 0.35, ease: 'power1.out' }, 0)
      tl.to(
        proxy,
        {
          px: restoreSnap.position.x,
          py: restoreSnap.position.y,
          pz: restoreSnap.position.z,
          lx: restoreSnap.target.x,
          ly: restoreSnap.target.y,
          lz: restoreSnap.target.z,
          fov: restoreSnap.fov,
          offsetBlend: 1,
          duration: 0.75,
          ease: 'power2.inOut',
        },
        0,
      )
      tl.to(proxy, { playerOp: 1, duration: 0.33, ease: 'power1.out' }, 0.42)
      cameraTween = tl
    })
  }

  return {
    ready,
    /** 물결·바람 등 환경 움직임 (동작 줄이기 설정이면 끈다) */
    setMotion(value: boolean) {
      motionEnabled = value
      environment.setEnabled(value)
    },
    /** 실시간 날씨와 시간대(DAY / SUNSET / NIGHT)를 조명·안개·구름·가로등에 반영한다 */
    setAtmosphere(weatherType: WeatherType, timeOfDay: TimeOfDay) {
      const timeChanged = timeOfDay !== currentTimeOfDay
      currentWeather = weatherType
      currentTimeOfDay = timeOfDay
      applySceneAtmosphere(timeChanged)
    },
    /** 실시간 날씨(SUNNY / CLOUDY / RAINY / SNOWY)를 조명과 안개에 반영한다 */
    setWeather(weatherType: WeatherType) {
      currentWeather = weatherType
      applySceneAtmosphere(false)
    },
    enterDialogue,
    exitDialogue,
    /** 걷기 시점이면 카메라만, 지도면 전경으로 되돌린다 */
    reset() {
      if (mode === 'dialogue') {
        return
      }
      if (walking) {
        walk.reset()
      } else {
        resetOverview()
      }
    },
    /** true: 걷기, false: 지도(마을 전경) */
    setWalking(value: boolean) {
      walking = value
      if (mode === 'dialogue') {
        return
      }
      mode = value ? 'walk' : 'map'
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
      cameraTween?.kill()
      cameraTween = null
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
      controls.removeEventListener('change', moveOverview)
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
