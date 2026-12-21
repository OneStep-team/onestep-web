import * as T from 'three'
import { createLoader, propUrl } from './Assets'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Pose, playground } from './Terraces'
import { at } from './Guard'

export const models = {
  sandbox: { label: '모래놀이대', focus: playground.sandpit, height: 0.42, span: 4.6 },
  seesaw: { label: '시소', focus: playground.seesaw, height: 0.63, span: 4.5 },
  cafe_set: { label: '빵집 테라스', focus: [14.3, 2.7, -31], height: 0.72, span: 5 },
  pot_daisy: { label: '데이지 화분', focus: [-3.25, 7.8, 0], height: 0.4, span: 3 },
  pot_pink: { label: '분홍 화분', focus: [3.25, 7.8, 0], height: 0.4, span: 3 },
  wood_stairs: { label: '나무 계단', focus: [9, -8.8, -23], height: 1.65, span: 10 },
  pot_violet: { label: '보라 화분', focus: [-3.8, 4.6, 0], height: 0.4, span: 3 },
  pot_marigold: { label: '금잔화 화분', focus: [2.75, 2.05, 0], height: 0.4, span: 3 },
  pot_primrose: { label: '앵초 화분', focus: [3.98, 5.3, 0], height: 0.4, span: 3 },
  rock_08: { label: '폭포 물가 바위', focus: [-5, -11, -32], height: 1, span: 7 },
  rock_10: { label: '폭포 절벽 바위', focus: [-3, -14, -32], height: 2, span: 8 },
  flowers_02: { label: '들꽃 02', focus: [-16.9, 3.6, 0], height: 0.2, span: 3 },
  flowers_04: { label: '들꽃 04', focus: [-16.2, 4.2, 0], height: 0.2, span: 3 },
  flowers_05: { label: '들꽃 05', focus: [6.4, -11.2, 0], height: 3.4, span: 3 },
  flowers_08: { label: '들꽃 08', focus: [6.8, -9.94, 0], height: 1.8, span: 3 },
  fountain: { label: '분수', focus: [0, 5, 0], height: 1.16, span: 6.6 },
  bridge: { label: '다리', focus: [8, 5.5, -10], height: 0.6, span: 7.5 },
  bench: { label: '벤치', focus: [-1.85, 1.45, 28], height: 0.6, span: 4.5 },
  streetlamp: { label: '가로등', focus: [3.54, 1.83, -48], height: 1.35, span: 5 },
  swing: { label: '그네', focus: playground.swing, height: 1.3, span: 6.2 },
  slide: { label: '미끄럼틀', focus: playground.slide, height: 1.1, span: 5.6 },
  cottage: { label: '주택', focus: [-12.2, 11, 36], height: 2, span: 7.8 },
  bakery: { label: '빵집', focus: [14.5, -0.7, -31], height: 1.8, span: 10.4 },
  town_hall: { label: '마을회관', focus: [9.4, -16.55, -17], height: 6.15, span: 8.6 },
  apple_tree: { label: '사과나무', focus: [-15.4, 17.8, -50], height: 1.95, span: 5.2 },
  orange_tree: { label: '오렌지나무', focus: [13.9, 16.6, 0], height: 1.95, span: 5.2 },
  bus_stop: { label: '정류장', focus: [17, -14.65, -9], height: 4.5, span: 7 },
  fence: { label: '울타리', focus: [9.4, -13.1, -24], height: 3.7, span: 11.6 },
  pine: { label: '소나무', focus: [21, 13, 0], height: 2, span: 7 },
  beach_lounger: { label: '해변 선베드', focus: [-13.4, -17.65, -132], height: -0.14, span: 3.3 },
  palm: { label: '야자수', focus: [-18, -15.3, 150], height: 0.88, span: 7 },
  flowers_01: { label: '꽃', focus: [2.8, 10.64, -54], height: 0.18, span: 2.65 },
  flowers_07: { label: '분홍 꽃', focus: [-5.11, 12.44, 0], height: 0.2, span: 3.4 },
  flowers_15: { label: '보라 꽃', focus: [4.83, 14.03, -25], height: 0.22, span: 3.5 },
  foliage_06: { label: '관목', focus: [2.8, 9.6, -34], height: 0.35, span: 4.2 },
  foliage_08: { label: '노란 꽃 관목', focus: [-5.5, 1.9, -32], height: 0.4, span: 4.2 },
  foliage_12: { label: '분홍 꽃 관목', focus: [2.8, 9.6, -35], height: 0.4, span: 4.2 },
  foliage_17: { label: '풀숲', focus: [5.7, 13.6, -25], height: 0.25, span: 4.5 },
  rock_03: { label: '강가 바위', focus: [5.7, 13.6, -25], height: 0.46, span: 5.3 },
  rock_12: { label: '작은 바위', focus: [-5.85, 12.35, 0], height: 0.32, span: 4.3 },
} satisfies Record<string, { label: string; focus: Pose; height: number; span: number }>

export type Model = keyof typeof models
export type Slot = { name: Model; matrix: T.Matrix4; railsOnly?: boolean }
export const names = Object.keys(models) as Model[]

export function modelFile(name: string) {
  return name === 'flowers_01' ? 'flowers_01_natural' : name
}

export function disposeMesh(root: T.Object3D) {
  const textures = new Set<T.Texture>()
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    if (mesh instanceof T.InstancedMesh) mesh.dispose()
    mesh.geometry.dispose()
    for (const material of [mesh.material].flat()) {
      for (const value of Object.values(material))
        if (value instanceof T.Texture) textures.add(value)
      material.dispose()
    }
  })
  textures.forEach((t) => {
    t.dispose()
    t.image?.close?.()
  })
}

// Keep the original UVs, vertex colours and maps when instancing the new props.
function texturedInstances(root: T.Group, slots: Slot[]) {
  const group = new T.Group()
  root.updateMatrixWorld()
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mesh = new T.InstancedMesh(o.geometry, o.material, slots.length)
    slots.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix.clone().multiply(o.matrixWorld)))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  })
  return group
}

// The old terrace furniture shares the bakery's wood mesh. Remove those
// triangles in village coordinates only, keeping the standalone GLB intact.
function clearTerrace(root: T.Group) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material.name !== 'Han_wood') return
    const g = o.geometry,
      p = g.attributes.position,
      index = g.index
    const kept: number[] = []
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      if (!tri.every((v) => p.getZ(v) > 2.34 && p.getX(v) > 0.2 && p.getY(v) < 1.2))
        kept.push(...tri)
    }
    g.setIndex(kept)
  })
}

// Bake solid colors per vertex, retaining separate glossy and matte batches.
export function batch(root: T.Group, name: Model, slots: Slot[]) {
  root.updateMatrixWorld(true)
  const groups = new Map<
    string,
    { parts: T.BufferGeometry[]; source: T.MeshStandardMaterial; picket: boolean }
  >()
  const flowerBed = name.startsWith('flowers_') && name !== 'flowers_01'
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const m = o.material
    if (flowerBed && m.name === name + '_AACC58') return
    if (!(m instanceof T.MeshStandardMaterial) || m.map || m.transparent || m.vertexColors)
      throw new Error('Unsupported material in ' + name)
    const glass = m.name === 'streetlamp_FFE49B'
    const picket = name === 'fence' && o.name.startsWith('Pickets')
    const key = [picket, glass, m.roughness, m.metalness, m.side].join('/')
    if (!groups.has(key)) groups.set(key, { parts: [], source: m, picket })
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld)
    if (flowerBed) g.translate(0, -0.04, 0)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) m.color.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    groups.get(key)!.parts.push(g)
  })
  if (!groups.size) throw new Error('Empty model: ' + name)
  const group = new T.Group()
  group.name = name
  for (const { source, parts, picket } of groups.values()) {
    const material = source.clone()
    if (source.name === 'streetlamp_FFE49B') {
      // 낮에는 은은하게, 노을·밤에는 setLanternIntensity() 로 밝게 켠다
      material.emissive.setHex(0xffa31c)
      material.emissiveIntensity = 1.1
      material.side = T.DoubleSide
      material.userData.isLanternGlass = true
    }
    if (name.startsWith('rock_')) material.flatShading = true
    material.vertexColors = true
    material.color.set(0xffffff)
    const placements = picket ? slots.filter((s) => !s.railsOnly) : slots
    const mesh = new T.InstancedMesh(mergeGeometries(parts), material, placements.length)
    placements.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix))
    mesh.castShadow = mesh.receiveShadow = true
    mesh.computeBoundingBox()
    group.add(mesh)
  }
  if (name === 'streetlamp') group.add(lanternGlow(slots))
  return group
}

// A single camera-facing glow pass for all lamps, depth-tested against the village.
function lanternGlow(slots: Slot[]) {
  const material = new T.ShaderMaterial({
    uniforms: {
      uStrength: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    vertexShader: `
      varying vec2 offset;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,1.94,0.,1.);
        offset=position.xy*2.;
        center.xy+=offset*.68;
        center.z+=.19;
        gl_FragColor=vec4(light*(1.-smoothstep(.5,1.,r)),1.);
      }`,
    fragmentShader: `
      uniform float uStrength;
      varying vec2 offset;
      void main(){
        float r=dot(offset,offset);
        vec3 light=vec3(1.,.63,.13)*.24*exp(-6.*r)
                  +vec3(1.,.92,.59)*.8*exp(-60.*r);
        gl_FragColor=vec4(light*uStrength,(1.-smoothstep(.5,1.,r))*min(1.,uStrength));
      }`,
  })
  const glow = new T.InstancedMesh(new T.PlaneGeometry(), material, slots.length)
  glow.userData.isLanternGlow = true
  slots.forEach(({ matrix }, i) => glow.setMatrixAt(i, matrix))
  glow.frustumCulled = false
  return glow
}

/** 시간대에 맞춰 가로등 유리 발광과 빛 번짐 세기를 조절한다 */
export function setLanternIntensity(
  root: T.Object3D | undefined,
  glassIntensity: number,
  glowStrength: number,
) {
  if (!root) {
    return
  }
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) {
      return
    }
    if (object.userData.isLanternGlow && object.material instanceof T.ShaderMaterial) {
      const uniform = object.material.uniforms.uStrength
      if (uniform) {
        uniform.value = glowStrength
      }
      return
    }
    const mat = object.material
    if (mat instanceof T.MeshStandardMaterial && mat.userData.isLanternGlass) {
      mat.emissiveIntensity = glassIntensity
    }
  })
}

export async function loadModels(slots: Slot[], onLoaded?: () => void) {
  const loader = await createLoader()
  const loaded = new Map<Model, T.Object3D>()
  await Promise.all(
    names.map(async (name) => {
      const url = propUrl(modelFile(name))
      try {
        const { scene } = await loader.loadAsync(url)
        const placements = slots.filter((s) => s.name === name)
        if (name === 'bakery') clearTerrace(scene)
        if (
          name.endsWith('_tree') ||
          name === 'cafe_set' ||
          name === 'bridge' ||
          name === 'wood_stairs'
        ) {
          loaded.set(name, texturedInstances(scene, placements))
          return
        }
        // Single placements keep their imported materials and textures.
        if (placements.length === 1 && name !== 'bus_stop') {
          scene.applyMatrix4(at(placements, 0).matrix)
          scene.traverse((o) => {
            if (!(o instanceof T.Mesh)) return
            o.castShadow = o.receiveShadow = true
          })
          loaded.set(name, scene)
          return
        }
        try {
          loaded.set(name, batch(scene, name, placements))
        } finally {
          disposeMesh(scene)
        }
      } catch (error) {
        console.warn('GLB 로딩 실패', name, error)
      } finally {
        onLoaded?.()
      }
    }),
  )
  return loaded
}
