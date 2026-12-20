import * as T from 'three'

import cliffUrl from '@/assets/images/village/cliff.webp'

import { riverBed } from './Shore'
import { SIZE } from './Terrain'

/*
 * 떠 있는 섬: 네모난 마을 테두리에서 시작해 아래로 갈수록 둥글고 좁아지는 흙덩이.
 * - 옆벽: 땅 높이를 따라 내려오는 절벽 (원래 3d-test 의 잘린 면)
 * - 밑동: 네모 → 둥근 모양으로 바뀌며 한 점으로 모인다
 * - 풀 테두리: 벽 위쪽을 감싸는 얇은 풀 띠
 * 흙 무늬(cliff.webp)는 높이 기준으로 붙여서 옆벽과 밑동의 줄무늬가 이어진다.
 * 모든 길이는 마을 지도 단위 (SIZE = 52) 이다.
 */
const half = SIZE / 2
/** 옆벽이 끝나고 밑동이 시작하는 높이 */
const WALL_BOTTOM = -2
/** 밑동 깊이 */
const DEPTH = 34
/** 테두리 한 바퀴에 흙 무늬를 몇 번 반복할지 (정수여야 이음매가 안 보인다) */
const REPEAT_AROUND = 14
/** 흙 무늬 한 장의 세로 길이 */
const TEXTURE_HEIGHT = (SIZE * 4) / REPEAT_AROUND
/** 테두리를 나누는 칸 수 (한 변) */
const STEPS = 104
const RINGS = 36

/** 테두리 둘레 위치(0 ~ 4*SIZE)를 네모 테두리 위의 점으로 */
function perimeterPoint(distance: number) {
  const side = Math.floor(distance / SIZE) % 4
  const t = (distance % SIZE) - half
  return new T.Vector3(t, 0, half).applyAxisAngle(new T.Vector3(0, 1, 0), (side * Math.PI) / 2)
}

function wallGeometry() {
  const columns = STEPS * 4
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let i = 0; i <= columns; i++) {
    const distance = (i / columns) * SIZE * 4
    const p = perimeterPoint(Math.min(distance, SIZE * 4 - 1e-6))
    const top = riverBed(p.x, p.z)
    const u = (distance / (SIZE * 4)) * REPEAT_AROUND
    positions.push(p.x, top, p.z, p.x, WALL_BOTTOM, p.z)
    uvs.push(u, top / TEXTURE_HEIGHT, u, WALL_BOTTOM / TEXTURE_HEIGHT)
    if (i < columns) {
      const a = i * 2
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function undersideGeometry() {
  const columns = STEPS * 4
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let j = 0; j <= RINGS; j++) {
    const t = j / RINGS
    const y = WALL_BOTTOM - t * DEPTH
    // 배가 불룩하다가 끝으로 갈수록 빠르게 좁아진다
    const size = Math.pow(Math.cos((t * Math.PI) / 2), 1.15)
    // 위는 네모(지수가 클수록 네모), 아래로 갈수록 동그랗게
    const power = 2.2 + 40 * Math.pow(1 - t, 3)
    for (let i = 0; i <= columns; i++) {
      const distance = (i / columns) * SIZE * 4
      const edge = perimeterPoint(Math.min(distance, SIZE * 4 - 1e-6))
      const angle = Math.atan2(edge.z, edge.x)
      const c = Math.abs(Math.cos(angle))
      const s = Math.abs(Math.sin(angle))
      const square = half / Math.max(c, s)
      const round = half * Math.pow(c ** power + s ** power, -1 / power)
      // 맨 윗줄은 옆벽 아래 모서리와 정확히 맞물린다
      const radius = j === 0 ? square : round
      // 울퉁불퉁한 흙덩이. 위쪽은 매끈하게 벽과 이어 준다
      const lumpy =
        1 +
        Math.sin(Math.PI * t) *
          (0.08 * Math.sin(3 * angle + 5 * t) +
            0.05 * Math.sin(7 * angle - 9 * t) +
            0.03 * Math.sin(13 * angle + 4 * t))
      const r = radius * size * lumpy
      positions.push(Math.cos(angle) * r, y, Math.sin(angle) * r)
      uvs.push((distance / (SIZE * 4)) * REPEAT_AROUND, y / TEXTURE_HEIGHT)
      if (j < RINGS && i < columns) {
        const a = j * (columns + 1) + i
        const b = a + columns + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** 벽 위쪽을 감싸는 풀 띠. 땅 높이를 따라 바깥으로 살짝 나와 있다 */
function lipGeometry() {
  const columns = STEPS * 4
  const positions: number[] = []
  const index: number[] = []
  const out = 0.25
  for (let i = 0; i <= columns; i++) {
    const distance = (i / columns) * SIZE * 4
    const p = perimeterPoint(Math.min(distance, SIZE * 4 - 1e-6))
    const top = riverBed(p.x, p.z)
    // 물가와 모래사장에서는 풀 띠를 얇게 한다
    const scallop = Math.abs(Math.sin(distance * 1.15))
    const depth = top < -0.05 ? 0.2 : 1.5 + 0.8 * scallop + 0.3 * Math.sin(distance * 0.37)
    const n = new T.Vector3(Math.sign(Math.round(p.x / half)), 0, Math.sign(Math.round(p.z / half)))
    positions.push(p.x + n.x * out, top + 0.02, p.z + n.z * out)
    positions.push(p.x + n.x * out, top - depth, p.z + n.z * out)
    if (i < columns) {
      const a = i * 2
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export function createIsland(onReady: () => void) {
  const texture = new T.TextureLoader().load(cliffUrl, onReady)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 4
  const soil = new T.MeshStandardMaterial({
    map: texture,
    // 원본 무늬가 진해서 살짝 밝고 따뜻하게 띄운다
    color: 0xffffff,
    emissive: 0xffe6cc,
    emissiveMap: texture,
    emissiveIntensity: 0.32,
    roughness: 1,
    side: T.DoubleSide,
  })
  const grass = new T.MeshStandardMaterial({ color: 0xa6d46a, roughness: 1, side: T.DoubleSide })

  const island = new T.Group()
  island.name = 'Floating island'
  const walls = new T.Mesh(wallGeometry(), soil)
  walls.receiveShadow = true
  const underside = new T.Mesh(undersideGeometry(), soil)
  const lip = new T.Mesh(lipGeometry(), grass)
  island.add(walls, underside, lip)

  return {
    island,
    /** 섬 밑동 끝 높이 (지도 단위) */
    bottom: WALL_BOTTOM - DEPTH,
    dispose() {
      for (const mesh of [walls, underside, lip]) {
        mesh.geometry.dispose()
      }
      soil.dispose()
      grass.dispose()
      texture.dispose()
    },
  }
}
