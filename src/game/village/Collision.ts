import { SIZE, unit } from './Terrain'
import { flights, flightLength, stairs, terraces, world, type Point, type Pose } from './Terraces'
import { at } from './Guard'

export const radius = 0.35 * unit
export const spawn: Point = [-2, 14]
export const bridges: Pose[] = [
  [-5, -7, 14],
  [3, -1.65, 59],
  [8, 5.5, -10],
]
// Deck spans local X, from -1.27 to +1.27. Rails run along Z = ±0.705.
export const bridgeScale = 5 / 2.54
export const bridgeSize = {
  length: 5,
  width: 2.4,
  rail: 1.13,
  post: 0.22,
  entry: 0.06,
  rise: 0.43,
}
export function deck(along: number) {
  const { length, entry, rise } = bridgeSize
  return entry + rise * (1 - ((2 * along) / length) ** 2)
}
export function local(x: number, z: number, [cx, cz, angle]: Pose): Point {
  const c = Math.cos((angle * Math.PI) / 180),
    s = Math.sin((angle * Math.PI) / 180)
  return [(x - cx) * c - (z - cz) * s, (x - cx) * s + (z - cz) * c]
}

type Kind = 'solid' | 'bank' | 'cliff'
type Obstacle = {
  x: number
  z: number
  c: number
  s: number
  w: number
  d: number
  r: number
  kind: Kind
}
/** 움직이는 캐릭터의 충돌 원 (지금 위치를 그때그때 읽는다) */
type Mover = { x: number; z: number; r: number }
const half = SIZE / 2
const bucket = (v: number) => Math.floor((v + half) / 2)
const key = (x: number, z: number) => x + z * (SIZE + 2)

export class Collision {
  readonly movers: Mover[] = []
  private cells = new Map<number, Obstacle[]>()
  private scale = 1
  private pose: Pose = [0, 0, 0]

  constructor() {
    for (const { outline } of terraces) this.line([...outline, at(outline, 0)], 0, 'cliff')
    for (const pose of bridges)
      this.place(pose, () => {
        const { rail, length, post } = bridgeSize
        for (const side of [-rail, rail]) this.box(0, side, length, post)
      })
    this.place(stairs, () => {
      for (const { top } of flights)
        for (const side of [-1.29, 1.29])
          this.box(side, top + flightLength / 2, 0.2, flightLength + 0.14)
    })
  }

  place(pose: Pose, build: () => void, scale = 1) {
    const previousScale = this.scale
    const prev = this.pose
    this.pose = [...world(prev, pose[0] * this.scale, pose[1] * this.scale), prev[2] + pose[2]]
    this.scale *= scale
    try {
      build()
    } finally {
      this.pose = prev
      this.scale = previousScale
    }
  }

  private insert(u: number, v: number, w: number, d: number, r: number, a: number, kind: Kind) {
    const [x, z] = world(this.pose, u * this.scale, v * this.scale)
    w *= this.scale
    d *= this.scale
    r *= this.scale
    a += (this.pose[2] * Math.PI) / 180
    const c = Math.cos(a),
      s = Math.sin(a)
    const obstacle = { x, z, c, s, w, d, r, kind }
    const dx = Math.abs(c) * w + Math.abs(s) * d + r + radius
    const dz = Math.abs(s) * w + Math.abs(c) * d + r + radius
    for (let i = bucket(x - dx); i <= bucket(x + dx); i++) {
      for (let j = bucket(z - dz); j <= bucket(z + dz); j++) {
        const id = key(i, j)
        if (!this.cells.has(id)) this.cells.set(id, [])
        this.cells.get(id)!.push(obstacle)
      }
    }
  }

  box(x: number, z: number, width: number, depth: number, yaw = 0) {
    this.insert(x, z, width / 2, depth / 2, 0, yaw, 'solid')
  }
  circle(x: number, z: number, r: number) {
    this.insert(x, z, 0, 0, r, 0, 'solid')
  }
  line(points: Point[], r: number, kind: Kind = 'solid') {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = at(points, i - 1),
        [u, v] = at(points, i)
      this.insert(
        (x + u) / 2,
        (z + v) / 2,
        Math.hypot(u - x, v - z) / 2,
        0,
        r,
        Math.atan2(z - v, u - x),
        kind,
      )
    }
  }

  /** self: 움직이는 캐릭터 자신 (자기 충돌 원에는 막히지 않는다) */
  blocked(x: number, z: number, self?: Mover) {
    return this.contact(x, z, self) !== null
  }

  // Return the outward normal of the first intersected obstacle.
  private contact(x: number, z: number, self?: Mover): Point | null {
    if (Math.abs(x) > half - radius) return [-Math.sign(x), 0]
    if (Math.abs(z) > half - radius) return [0, -Math.sign(z)]
    for (const mover of this.movers) {
      if (mover === self) continue
      const dx = x - mover.x,
        dz = z - mover.z
      const len = Math.hypot(dx, dz)
      if (len < radius + mover.r) return len ? [dx / len, dz / len] : [0, 0]
    }
    const list = this.cells.get(key(bucket(x), bucket(z)))
    if (!list) return null
    for (const o of list) {
      const dx = x - o.x,
        dz = z - o.z
      const u = Math.max(0, Math.abs(dx * o.c - dz * o.s) - o.w)
      const v = Math.max(0, Math.abs(dx * o.s + dz * o.c) - o.d)
      if (u * u + v * v >= (radius + o.r) ** 2) continue
      if (
        o.kind === 'bank' &&
        bridges.some((p) => {
          const [along, across] = local(x, z, p)
          return (
            Math.abs(along) <= bridgeSize.length / 2 + 0.05 && Math.abs(across) <= bridgeSize.rail
          )
        })
      )
        continue
      if (o.kind === 'cliff') {
        const [side, run] = local(x, z, stairs)
        if (Math.abs(side) <= 1.29 && flights.some(({ top }) => Math.abs(run - top) < 0.55))
          continue
      }
      const len = Math.hypot(u, v)
      if (!len) return [0, 0]
      const nx = (Math.sign(dx * o.c - dz * o.s) * u) / len
      const nz = (Math.sign(dx * o.s + dz * o.c) * v) / len
      return [nx * o.c + nz * o.s, -nx * o.s + nz * o.c]
    }
    return null
  }

  // Limit each substep and remove the component directed into a wall.
  move(pos: { x: number; z: number }, dx: number, dz: number, self?: Mover) {
    const n = Math.ceil(Math.hypot(dx, dz) / 0.06)
    if (!n) return
    dx /= n
    dz /= n
    for (let i = 0; i < n; i++) {
      const { x, z } = pos
      const normal = this.contact(x + dx, z + dz, self)
      if (!normal) {
        pos.x += dx
        pos.z += dz
        continue
      }
      const [nx, nz] = normal
      const inward = dx * nx + dz * nz
      const u = x + dx - inward * nx,
        v = z + dz - inward * nz
      if (!this.blocked(u, v, self)) {
        pos.x = u
        pos.z = v
      }
    }
  }
}
