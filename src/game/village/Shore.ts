import * as T from 'three'
import type { Point } from './Terraces'
import { at } from './Guard'

export const waterLevel = -0.66
export const river: Point[] = [
  [-4.5, -11.8],
  [-5, -11],
  [-5.5, -9.7],
  [-5, -7],
  [-3.5, -4.1],
  [0.5, -2.85],
  [3, -1.65],
  [6.8, 0.9],
  [8, 4],
  [8, 7],
  [9.6, 11],
  [10, 16],
  [12, 20],
  [14.8, 24],
  [15, 26],
]
export const inlet: Point[] = [at(river, 2), [-7.6, -9.55], [-9.7, -10.38]]
const smooth = T.MathUtils.smoothstep
// The sandy path descends gradually between the western hill and the pool.
export function sandDepth(x: number, z: number) {
  return -z - 8.9 - 0.31 * Math.sin(x * 1.1) - Math.max(0, x + 12) * 0.62 - Math.max(0, x + 8) * 1.7
}
export function beachHeight(x: number, z: number) {
  return (waterLevel + 0.018) * smooth(sandDepth(x, z), -0.12, 3.95)
}

// Sample the same splines as the water ribbons and their collision capsules.
// Only visit nearby segments while sculpting the ground.
const cells = new Map<
  number,
  { x: number; z: number; dx: number; dz: number; len: number; r: number }[]
>()
const key = (x: number, z: number) => Math.floor(x / 4) + 32 * Math.floor(z / 4)
for (const points of [river, inlet]) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)))
  const samples = curve.getPoints(points.length * 6)
  for (let i = 1; i < samples.length; i++) {
    const { x, z } = at(samples, i - 1),
      dx = at(samples, i).x - x,
      dz = at(samples, i).z - z
    const segment = { x, z, dx, dz, len: dx * dx + dz * dz, r: points === river ? 1.675 : 1.475 }
    for (let u = -1; u <= 1; u++)
      for (let v = -1; v <= 1; v++) {
        const k = key(x + 4 * u, z + 4 * v)
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k)!.push(segment)
      }
  }
}
export function bankDistance(x: number, z: number) {
  let d = 3
  const near = cells.get(key(x, z))
  if (near)
    for (const s of near) {
      const u = x - s.x,
        v = z - s.z
      const t = T.MathUtils.clamp((u * s.dx + v * s.dz) / s.len, 0, 1)
      d = Math.min(d, Math.sqrt((u - t * s.dx) ** 2 + (v - t * s.dz) ** 2) - s.r)
    }
  return d
}
export function riverBed(x: number, z: number, d = bankDistance(x, z)) {
  const ground = beachHeight(x, z)
  const sand = smooth(sandDepth(x, z), 0.18, 1.85)
  const shore = waterLevel - 0.21 + (ground - waterLevel + 0.21) * smooth(d, -0.32, 0.19)
  return Math.min(ground, T.MathUtils.lerp(shore, ground, sand))
}
export function sculpt(g: T.PlaneGeometry) {
  const p = g.getAttribute('position')
  const grass = new T.Color(0xb3d673),
    sand = new T.Color(0xffe4ac)
  const color = new T.Color(),
    colors = new Float32Array(p.count * 3)
  const banks = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = -p.getY(i),
      d = bankDistance(x, z)
    p.setZ(i, riverBed(x, z, d))
    const beach = smooth(sandDepth(x, z) + 0.08 * Math.sin(4 * x + z), -0.15, 0.43)
    color.copy(grass).lerp(sand, beach)
    banks.setXY(i, d, beach)
    color.toArray(colors, 3 * i)
  }
  g.setAttribute('bank', banks)
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  g.computeVertexNormals()
}
