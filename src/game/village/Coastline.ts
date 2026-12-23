import * as T from 'three'
import { at } from './Guard'
import { bankDistance, river, riverBed, sandDepth, waterLevel } from './Shore'
import { SIZE } from './Terrain'
import { coast, rise, terraceHeight, type Point } from './Terraces'

/*
 * 네모난 마을 테두리 바깥으로 이어지는 해안: 풀 언덕 → 모래사장 → 바다.
 * 걸어 다니는 땅(SIZE)은 그대로 두고, 보이는 섬만 둥글게 넓힌다.
 * 모든 길이는 마을 지도 단위 (SIZE = 52) 이다.
 */
const half = SIZE / 2
export const seaLevel = waterLevel + 0.036
const smooth = T.MathUtils.smoothstep
const lerp = T.MathUtils.lerp

/** 마을 밖으로 이어지는 길: 만나는 변, 변 위의 자리, 폭의 절반 */
const ROADS = [
  { side: 'south', at: -10, half: 1.5, stone: false },
  { side: 'east', at: 5, half: 1.25, stone: false },
  { side: 'east', at: -11, half: 0.92, stone: true },
] as const

const clamp = (v: number) => T.MathUtils.clamp(v, -half, half)

/** 테두리에서 가장 가까운 점과 그곳에서 떨어진 거리 */
function fromEdge(x: number, z: number) {
  const ex = clamp(x)
  const ez = clamp(z)
  return { ex, ez, out: Math.hypot(x - ex, z - ez) }
}

/** 테두리에서 물가까지의 거리. 원래 있던 북서쪽 바다에서는 0 이다 */
export function shoreWidth(x: number, z: number) {
  const { ex, ez } = fromEdge(x, z)
  const angle = Math.atan2(z, x)
  // 변의 가운데가 모서리보다 불룩해서 섬이 네모로 보이지 않는다
  const bulge = 1 - (Math.min(Math.abs(ex), Math.abs(ez)) / half) ** 2
  const wavy =
    5.2 +
    3.4 * bulge +
    0.9 * Math.sin(3 * angle + 0.6) +
    0.7 * Math.sin(7 * angle + 2) +
    0.35 * Math.sin(13 * angle)
  // 원래 해안선(coast)의 두 끝에서 너비 0 으로 시작해 부드럽게 넓어진다
  const fromSea = Math.min(
    ez <= -half ? ex - at(coast, coast.length - 1)[0] : Infinity,
    ex <= -half ? ez - at(coast, 0)[1] : Infinity,
  )
  return wavy * smooth(fromSea, 0, 9)
}

const hillAt = (x: number, z: number) =>
  terraceHeight(
    T.MathUtils.clamp(x, -half + 0.02, half - 0.02),
    T.MathUtils.clamp(z, -half + 0.02, half - 0.02),
  )

/** 테두리를 따라 언덕 높이를 고르게 편 값. 계단식 절벽이 바깥에서 비탈로 풀린다 */
function softHill(ex: number, ez: number) {
  let sum = 0
  for (let i = -6; i <= 6; i++) {
    const d = i * 0.55
    sum += Math.abs(ex) >= half ? hillAt(ex, clamp(ez + d)) : hillAt(clamp(ex + d), ez)
  }
  return sum / 13
}

/** 남쪽으로 빠져나가는 강이 바다까지 이어지는 물길의 깊이 (0 이면 물길이 아니다) */
function channel(ex: number, ez: number, out: number) {
  return ez >= half ? Math.min(0, riverBed(mouth(ex, out), ez)) : 0
}

/** 강어귀는 바다로 갈수록 넓어진다. 넓어지기 전의 x 자리를 돌려준다 */
function mouth(ex: number, out: number) {
  const [centre] = at(river, river.length - 1)
  return centre + (ex - centre) / (1 + 0.012 * out * out)
}

/** 마을 밖 땅 높이 */
export function coastHeight(x: number, z: number) {
  const { ex, ez, out } = fromEdge(x, z)
  const width = Math.max(shoreWidth(x, z), 0.05)
  const u = out / width
  const hill =
    lerp(hillAt(ex, ez), softHill(ex, ez), smooth(u, 0, 0.3)) * (1 - smooth(u, 0.02, 0.8))
  const bed = riverBed(ex, ez)
  const carved = channel(ex, ez, out)
  // 원래 모래사장은 수면보다 살짝 낮으므로 바깥에서는 수면 위로 올린다
  const flat =
    carved < 0 ? 0 : lerp(bed, Math.max(bed, -0.56), smooth(u, 0, 0.5) * smooth(width, 0.4, 2.5))
  const beach = lerp(flat, seaLevel, smooth(u, 0.5, 1)) - 1.6 * Math.max(0, u - 0.97)
  return Math.min(hill + beach, carved < 0 ? carved : Infinity)
}

/** 바다 색을 정하는 물가까지의 거리. 바다 쪽이 + 이다 */
function seaDistance(x: number, z: number, outline: Point[]) {
  let best = Infinity
  for (let i = 1; i < outline.length; i++) {
    const [ax, az] = at(outline, i - 1)
    const [bx, bz] = at(outline, i)
    const dx = bx - ax
    const dz = bz - az
    const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  const { ex, ez, out } = fromEdge(x, z)
  const signed = out >= shoreWidth(x, z) ? best : -best
  // 강어귀에서는 모래 대신 물빛이 이어진다
  return Math.max(signed, lerp(-9, 3.4, smooth(-channel(ex, ez, out), 0.45, 0.85)))
}

/** 네모 테두리를 도는 세로줄. 모서리에서는 부채꼴로 펼친다. [테두리 점, 바깥 방향] */
function columns() {
  const list: { x: number; z: number; dx: number; dz: number }[] = []
  const steps = SIZE * 4
  for (let side = 0; side < 4; side++) {
    const angle = (side * Math.PI) / 2
    const c = Math.round(Math.cos(angle))
    const s = Math.round(Math.sin(angle))
    for (let i = 0; i <= steps; i++) {
      const t = -half + (i / steps) * SIZE
      list.push({ x: c * half - s * t, z: s * half + c * t, dx: c, dz: s })
    }
    for (let i = 1; i < 24; i++) {
      const a = angle + (i / 24) * (Math.PI / 2)
      list.push({ x: (c - s) * half, z: (s + c) * half, dx: Math.cos(a), dz: Math.sin(a) })
    }
  }
  list.push(at(list, 0))
  return list
}

/** 세로줄마다 바깥으로 점을 찍어 띠 모양 면을 만든다 */
function skirt(
  rings: number,
  point: (column: ReturnType<typeof columns>[number], ring: number) => T.Vector3,
) {
  const list = columns()
  const positions: number[] = []
  const index: number[] = []
  list.forEach((column, i) => {
    for (let j = 0; j < rings; j++) {
      positions.push(...point(column, j).toArray())
      if (i + 1 < list.length && j + 1 < rings) {
        const a = i * rings + j
        index.push(a, a + rings, a + 1, a + rings, a + rings + 1, a + 1)
      }
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  return geometry
}

/** 풀 언덕과 모래사장. 색은 마을 땅과 같은 색을 쓴다 */
export function coastGeometry() {
  const rings = 34
  const spot = new T.Vector3()
  const geometry = skirt(rings, ({ x, z, dx, dz }, j) => {
    const width = shoreWidth(x + dx * 0.01, z + dz * 0.01)
    // 첫 줄은 마을 땅 가장자리를 살짝 덮어 이음매를 가린다
    const out = j === 0 ? 0 : ((j - 1) / (rings - 2)) ** 1.15 * (width * 1.35 + 1.2)
    const px = x + dx * out
    const pz = z + dz * out
    spot.set(px, coastHeight(px, pz), pz)
    if (j > 0) return spot
    // 물속에 잠긴 가장자리는 덮지 않는다 (물 위로 선이 비친다)
    const wet = riverBed(x, z) < -0.3 && hillAt(x, z) === 0
    return wet ? spot.setY(spot.y - 0.3) : spot.set(x - dx * 0.09, spot.y + 0.006, z - dz * 0.09)
  })
  geometry.computeVertexNormals()
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const colors = new Float32Array(position.count * 3)
  const uv = new Float32Array(position.count * 2)
  const grass = new T.Color(0xb3d673)
  const terraceGrass = [new T.Color(0xa4ce70), new T.Color(0xb1d671)]
  const sand = new T.Color(0xffe4ac)
  const clay = new T.Color(0xd59a6c)
  const dirt = new T.Color(0xf1c994)
  const paving = new T.Color(0xafadaa)
  const color = new T.Color()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const { ex, ez, out } = fromEdge(x, z)
    const u = out / Math.max(shoreWidth(x, z), 0.05)
    const wave = 0.04 * Math.sin(x * 1.3 + z * 0.9) + 0.03 * Math.sin(x * 3.1 - z * 2.3)
    // 경계에서는 맞닿은 단의 풀색으로 시작한다 (Village.ts 의 단 색과 같다)
    const level = Math.round(hillAt(ex, ez) / rise)
    color.copy(grass)
    if (level) color.lerp(at(terraceGrass, level % 2), 1 - smooth(u, 0.05, 0.4))
    const steep = 1 - smooth(normal.getY(i), 0.3, 0.46)
    color.lerp(clay, hillAt(ex, ez) > 0 || softHill(ex, ez) > 0 ? steep : 0)
    for (const road of ROADS) {
      const onSide = road.side === 'south' ? ez >= half : ex >= half
      if (!onSide) continue
      const across = Math.abs((road.side === 'south' ? x : z) - road.at)
      // 마을 안 길은 비스듬히 끝나므로 만나는 곳을 조금 넓혀 틈을 덮는다
      const wobble =
        0.12 * Math.sin(out * 1.7) - (road.stone ? 0 : 0.25 * (1 - smooth(out, 0, 1.6)))
      color.lerp(
        road.stone ? paving : dirt,
        1 - smooth(across + wobble, road.half - 0.15, road.half + 0.15),
      )
    }
    color.lerp(sand, smooth(u + wave, 0.56, 0.68))
    // 북서쪽 모래사장이 마을 밖으로 이어지는 곳
    if (ex <= -half || ez <= -half) {
      color.lerp(sand, hillAt(ex, ez) > 0 ? 0 : smooth(sandDepth(ex, ez), -0.15, 0.43))
    }
    if (ez >= half) {
      color.lerp(clay, 1 - smooth(bankDistance(mouth(ex, out), ez), 0.02, 0.16))
    }
    color.toArray(colors, i * 3)
    uv[i * 2] = x / 7
    uv[i * 2 + 1] = z / 7
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geometry
}

/** 섬을 둘러싼 바다. channel.x 에 물가까지의 거리를 담아 물 셰이더가 색을 정한다 */
export function seaGeometry() {
  const outline: Point[] = columns()
    .filter((_, i) => i % 6 === 0)
    .map(({ x, z, dx, dz }) => {
      const width = shoreWidth(x + dx * 0.01, z + dz * 0.01)
      return [x + dx * width, z + dz * width] as Point
    })
    // 원래 바다와 맞닿은 테두리는 물가가 아니다
    .filter(([x, z]) => !((x <= -half && z < -20) || (z <= -half && x < -6)))
  // 북동쪽 모서리에서 시작하므로 서쪽 끝과 북쪽 시작 사이에 원래 해안선을 끼운다
  const cut = outline.findIndex(([x, z]) => z <= -half && x > -6 && x < 0)
  outline.splice(cut < 0 ? outline.length : cut, 0, ...coast)

  const near = 32
  const far = [16, 22, 32, 50, 90, 170, 330]
  const spot = new T.Vector3()
  const geometry = skirt(near + far.length, ({ x, z, dx, dz }, j) => {
    const out = j < near ? j * 0.42 : at(far, j - near)
    return spot.set(x + dx * out, seaLevel, z + dz * out)
  })
  const position = geometry.getAttribute('position')
  const distance = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const d = fromEdge(x, z).out > 15 ? 12 : seaDistance(x, z, outline)
    distance[i * 2] = d
    // 뭍 아래로는 바다를 내려 땅 위로 비치지 않게 한다
    position.setY(i, seaLevel - 0.35 * smooth(-d, 0.5, 1.6))
  }
  geometry.setAttribute('channel', new T.BufferAttribute(distance, 2))
  geometry.computeVertexNormals()
  return geometry
}

/** 마을 밖 길이나 물길 위인지. 나무와 덤불을 심을 자리를 고를 때 쓴다 */
export function onPassage(x: number, z: number, margin: number) {
  const { ex, ez } = fromEdge(x, z)
  if (ez >= half && bankDistance(ex, ez) < margin) return true
  return ROADS.some(
    (road) =>
      (road.side === 'south' ? ez >= half : ex >= half) &&
      Math.abs((road.side === 'south' ? x : z) - road.at) < road.half + margin,
  )
}
