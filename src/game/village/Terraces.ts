import * as T from 'three'
import { at } from './Guard'

export type Point = [number, number]
export type Pose = [x: number, z: number, degrees: number]
export const coast: Point[] = [
  [-26, -20],
  [-22, -19.3],
  [-18, -19.45],
  [-14, -20.25],
  [-11, -21.35],
  [-8, -23.1],
  [-6, -26],
]
export const stairs: Pose = [9, -8.8, -23]
export const falls: Pose = [-5, -11, -32]
export const rise = 1.6
export const reach = 3.85

// Move the whole playground, including the bench and close-up camera targets.
const playgroundZ = -1.55
export const playground = {
  swing: [-14.2, -1.6 + playgroundZ, 22],
  slide: [-10.95, 0.45 + playgroundZ, 48],
  sandpit: [-14.95, 2.7 + playgroundZ, 28],
  seesaw: [-10.7, 3.45 + playgroundZ, 24],
  bench: [-17.8, 2 + playgroundZ, 108],
} satisfies Record<string, Pose>

export function world([x, z, angle]: Pose, u: number, v: number): Point {
  const a = T.MathUtils.degToRad(angle)
  return [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)]
}

function lip(level: number): Point[] {
  const z = -level * reach
  return [-3.5, -2, 2, 3.5].map((x) => world(falls, x, z))
}
function landing(run: number): Point[] {
  return [-2, 2].map((x) => world(stairs, x, run))
}

// Round the contour corners while retaining straight cuts for the water and stairs.
function contour(points: Point[]): Point[] {
  const out: Point[] = []
  points.forEach(([x, z], i) => {
    const prev = at(points, (i + points.length - 1) % points.length),
      next = at(points, (i + 1) % points.length)
    const r = Math.abs(x) === 26 || z === -26 ? 0 : 0.26
    if (!r) {
      out.push([x, z])
      return
    }
    for (let j = 0; j <= 5; j++) {
      const t = j / 5,
        a = r * (1 - t) ** 2,
        b = r * t * t
      out.push([
        x + a * (prev[0] - x) + b * (next[0] - x),
        z + a * (prev[1] - z) + b * (next[1] - z),
      ])
    }
  })
  return out
}

export const terraces = [
  {
    level: 1,
    outline: contour([
      ...lip(0),
      [0, -8.4],
      [3, -8.8],
      [5, -8.5],
      ...landing(0.6),
      [13, -7.1],
      [17, -7.9],
      [21, -6.1],
      [26, -5.6],
      [26, -26],
      [-3, -26],
      [-8.9, -16],
    ]),
  },
  {
    level: 2,
    outline: contour([
      ...lip(1),
      [2, -11.9],
      [3.6, -10.5],
      [6, -10.1],
      ...landing(-3.8),
      [15, -10.6],
      [19, -11],
      [23, -9.8],
      [26, -9.3],
      [26, -26],
      [-2.5, -26],
      [-6.5, -18],
    ]),
  },
  {
    level: 3,
    outline: contour([
      ...lip(2),
      [4, -16.1],
      [5, -19.9],
      [11, -20.6],
      [15, -19.1],
      [20, -18.8],
      [22, -15.7],
      [26, -14.3],
      [26, -26],
      [-2, -26],
      [-4.2, -21],
    ]),
  },
  {
    level: 4,
    outline: contour([
      ...lip(3),
      [5, -21.9],
      [10, -23.4],
      [15, -22.7],
      [20, -22.4],
      [24, -19.9],
      [26, -19.8],
      [26, -26],
      [-1.5, -26],
    ]),
  },
  {
    level: 1,
    outline: contour([
      [-26, 3],
      [-22, 2],
      [-20, -0.8],
      [-20, -4],
      [-16, -5.4],
      [-13.6, -5.6],
      [-14.8, -8.8],
      [-16.7, -11.1],
      [-21, -10.7],
      [-26, -13],
    ]),
  },
  {
    level: 2,
    outline: contour([
      [-26, -1],
      [-23, -2],
      [-22.7, -5],
      [-20, -7],
      [-16.5, -7.3],
      [-16.8, -9.8],
      [-21, -9.5],
      [-26, -11.4],
    ]),
  },
]

export function terraceHeight(x: number, z: number) {
  let height = 0
  for (const { level, outline } of terraces) {
    let inside = false
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [ax, az] = at(outline, i),
        [bx, bz] = at(outline, j)
      if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) inside = !inside
    }
    if (inside) height = Math.max(height, level * rise)
  }
  return height
}

// Each imported staircase has ten treads and rises 1.126 model units.
export const flightLength = 2.7
export const flights = [
  { top: 0.6, base: 0 },
  { top: -3.8, base: rise },
]
export function tread(run: number) {
  for (const { top, base } of flights) {
    const distance = top + flightLength - run
    if (distance >= 0 && distance <= flightLength)
      return base + ((1 + Math.min(9, Math.floor((distance * 10) / flightLength))) * rise) / 10
  }
  return undefined
}
