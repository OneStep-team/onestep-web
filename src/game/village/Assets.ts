import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/*
 * 마을 GLB 위치. 3d-test 의 압축본(Meshopt)만 public/models 에 둔다.
 * - props: 마을 배치 모델 40개
 * - water: 폭포·강·해변 3개 (물 부분만 꺼내 쓴다)
 */
const base = `${import.meta.env.BASE_URL}models/`

export function propUrl(file: string) {
  return `${base}props/${file}.glb`
}

export function waterUrl(name: 'waterfall' | 'river' | 'beach') {
  return `${base}water/${name}.glb`
}

/** 뼈대와 동작이 든 캐릭터. character-kit 에서 만든다 */
export function characterUrl(key: string) {
  return `${base}characters/${key}.glb`
}

/** Meshopt 디코더를 붙인 로더. 디코더는 처음 부를 때 한 번만 불러온다 */
export async function createLoader() {
  const loader = new GLTFLoader()
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  loader.setMeshoptDecoder(MeshoptDecoder)
  return loader
}
