import { beachHeight, riverBed, waterLevel, river, inlet, sandDepth } from './Shore'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import {
  coast,
  type Point,
  type Pose,
  stairs,
  flights,
  flightLength,
  falls,
  rise,
  reach,
  terraces,
  terraceHeight,
  tread,
  world,
  playground,
} from './Terraces'
import { SIZE, unit } from './Terrain'
import { coastHeight, onPassage, seaGeometry, seaLevel, shoreWidth } from './Coastline'
import { Collision, bridges, bridgeSize, bridgeScale, deck, local } from './Collision'
import type { Finish } from './Surfaces'
import type { Model, Slot } from './Models'
import { at } from './Guard'
// 원본 그림처럼 광장에서 눈에 띄도록 분수를 키운다 (동료 피드백 1)
const FOUNTAIN_SCALE = 1.3
export const fountainRadius = 1.88 * FOUNTAIN_SCALE
const edge = SIZE / 2
const rad = T.MathUtils.degToRad
const pathTint = 0xf1c994,
  sand = 0xffebbf,
  water = 0x73b7ea,
  wood = 0x965735,
  oak = 0xd6985b
/** 섬을 둘러싼 바다. 물 셰이더가 물가까지의 거리(channel.x)로 색을 정한다 */
const OPEN_SEA = 0x579ed6
const cream = 0xffeac0,
  roof = 0xd76643,
  stone = 0xe6d8ca,
  leaf = 0x86b949

// Positions are shared by the models, entrance paths and walking surfaces.
export const lots: Record<'cottage' | 'bakery' | 'town_hall', Pose> = {
  cottage: [-12.2, 11, 36],
  bakery: [14.5, -0.7, -31],
  town_hall: [9.4, -16.55, -17],
}

export function lotPoint(pose: Pose, u: number, v: number) {
  return world(pose, u * unit, v * unit)
}

// Keep the player at deck, tread and terrace height during layout testing.
export function surface(x: number, z: number) {
  const [side, run] = local(x, z, stairs)
  const step = tread(run)
  if (Math.abs(side) <= 1.29 && step !== undefined) return step
  const hill = terraceHeight(x, z)
  if (x < 0 && z > 9) {
    const [u, v] = local(x, z, lots.cottage).map((value) => value / unit) as Point
    if (Math.abs(u - 0.74) < 0.75 && v >= 2.2 && v <= 3) return v > 2.7 ? 0.15 * unit : 0.3 * unit
  }
  if (hill === 2 * rise) {
    const [u, v] = local(x, z, lots.town_hall).map((value) => value / unit) as Point
    if (Math.abs(u) < 0.77 && v >= 2.2 && v <= 2.78)
      return hill + (v > 2.43 ? 0.15 * unit : 0.3 * unit)
  }
  if (hill) return hill
  if (x > 10 && z > 0) {
    const [u, v] = local(x, z, lots.bakery).map((value) => value / unit) as Point
    if (Math.abs(u) < 0.62 && v >= 1.52 && v <= 1.92) return 0.11 * unit
    if (Math.abs(u + 0.2) < 0.48 && v > 1.92 && v < 3.58) return 0.075 * unit
  }
  for (const pose of bridges) {
    const [along, across] = local(x, z, pose)
    if (Math.abs(along) <= bridgeSize.length / 2 && Math.abs(across) <= bridgeSize.width / 2)
      return deck(along)
  }
  if (Math.hypot(x, z - 5) <= 5.15) return 0.0625
  return beachHeight(x, z)
}

export function createVillage() {
  const collision = new Collision()
  const parts: T.BufferGeometry[] = []
  const finishes = new Map<T.BufferGeometry, Finish>()
  // Water vertices carry the local downstream direction and surface type.
  // Store separately until baking so the fountain fallback can use plain geometry.
  const currents = new Map<T.BufferGeometry, T.BufferAttribute>()
  const palette = new Map<number, Finish>([
    [pathTint, 'soil'],
    [sand, 'soil'],
    [water, 'river'],
    [0x589fd7, 'river'],
    [OPEN_SEA, 'river'],
    [0x86d7db, 'river'],
    [0x87cce8, 'river'],
    [0xfffcdf, 'river'],
    [0xe5fbff, 'river'],
    [0xe4ab80, 'cliff'],
    [0xeab98f, 'cliff'],
    [0xb1d671, 'grass'],
    [0xa4ce70, 'grass'],
  ])
  const slots: Slot[] = []
  const placeholders = new Map<Model, T.BufferGeometry[]>()
  function slot(
    name: Model,
    x: number,
    y: number,
    z: number,
    yaw = 0,
    s = 1,
    width = s,
    depth = s,
  ) {
    const matrix = new T.Matrix4().makeRotationY(yaw)
    matrix.scale(new T.Vector3(width, s, depth)).setPosition(x, y, z)
    slots.push({ name, matrix })
  }
  function mark(name: Model, start: number) {
    if (!placeholders.has(name)) placeholders.set(name, [])
    placeholders.get(name)!.push(...parts.slice(start))
  }
  // Rotate whole lots before merging so doors, roofs and props stay aligned.
  function place([x, z, angle]: Pose, build: () => void, scale = 1, base = 0) {
    const start = parts.length,
      first = slots.length
    collision.place([x, z, angle], build, scale)
    const transform = new T.Matrix4()
      .makeRotationY(rad(angle))
      .scale(new T.Vector3(scale, scale, scale))
      .setPosition(x, base * (1 - scale), z)
    for (let i = start; i < parts.length; i++) at(parts, i).applyMatrix4(transform)
    for (let i = first; i < slots.length; i++) at(slots, i).matrix.premultiply(transform)
  }
  // Widen the land between anchors without enlarging furniture or buildings.
  function fixed(pose: Pose, build: () => void, base = 0) {
    place(pose, build, unit, base)
  }
  function around(x: number, y: number, z: number, build: () => void) {
    fixed([x * (1 - unit), z * (1 - unit), 0], build, y)
  }
  function add(
    shape: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    yaw = 0,
    roll = 0,
  ) {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.deleteAttribute('uv')
    g.rotateZ(roll).rotateY(yaw).translate(x, y, z)
    const rgb = new T.Color(color)
    const data = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    const finish = palette.get(color)
    if (finish) finishes.set(g, finish)
    if (finish === 'river') {
      const current = new T.BufferAttribute(new Float32Array(data.length), 3)
      const open = color === OPEN_SEA
      const sea = open || color === 0x589fd7 || color === 0x86d7db
      const kind =
        color === 0x87cce8 ? 2 : color === 0xfffcdf ? 3 : color === 0xe5fbff ? 4 : open ? 1.3 : sea ? 1 : 0
      const angle = rad(falls[2])
      for (let i = 0; i < current.count; i++) {
        current.setXYZ(i, sea ? 0.17 : Math.sin(angle), sea ? 0.38 : Math.cos(angle), kind)
      }
      currents.set(g, current)
    }
    parts.push(g)
  }
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    roll = 0,
    r = 0,
  ) {
    add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      yaw,
      roll,
    )
  }
  function disc(c: number, x: number, y: number, z: number, r: number, h: number, top = r) {
    add(new T.CylinderGeometry(top, r, h, 32), c, x, y, z)
  }
  function ball(c: number, x: number, y: number, z: number, r: number) {
    add(new T.IcosahedronGeometry(r, 1), c, x, y, z)
  }
  function strip(points: Point[], width: number, color: number, height: number, roundEnd = false) {
    const path = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, height, z)))
    const coords: number[] = []
    const segments = points.length * (color === pathTint ? 20 : 6)
    const count = segments + (roundEnd ? 12 : 0)
    const across =
      color === water
        ? [0, 0.055, 0.24, 0.76, 0.945, 1]
        : color === pathTint
          ? [0, 0.08, 0.92, 1]
          : [0, 1]
    const n = across.length
    if (color === water || color === 0x86d7db) {
      const line = path.getPoints(segments)
      // Exclude the buried end so the sand remains walkable.
      if (points === inlet) line.pop()
      collision.line(
        line.map((p) => [p.x, p.z]),
        width / 2,
        'bank',
      )
    }
    const lengths = path.getLengths(segments)
    const tangents: T.Vector3[] = []
    for (let i = 0; i <= count; i++) {
      const u = Math.min(i / segments, 1)
      const p = path.getPoint(u),
        t = path.getTangent(u)
      tangents.push(t)
      // Round the end to match the last capsule in the bank collider.
      const angle = i > segments ? (((i - segments) / (count - segments)) * Math.PI) / 2 : 0
      if (i > segments) {
        const advance = (width / 2) * Math.sin(angle)
        p.addScaledVector(t, advance)
        lengths.push(at(lengths, segments) + advance)
      }
      for (const f of across) {
        const wobble =
          color === pathTint
            ? 0.065 * Math.sin(p.x * 3 + p.z * 4 + 5 * f)
            : color === water
              ? 0.083 * Math.sin(p.x * 1.3 + p.z * 1.7 + 4 * f) * Math.abs(2 * f - 1)
              : 0
        const k = ((f - 0.5) * width + wobble) * Math.cos(angle)
        const x = Math.abs(p.x) >= edge ? Math.sign(p.x) * edge : p.x + t.z * k
        const z = Math.abs(p.z) >= edge ? Math.sign(p.z) * edge : p.z - t.x * k
        const y =
          color === pathTint
            ? height + riverBed(x, z) - 0.05 * T.MathUtils.smoothstep(sandDepth(x, z), 0, 1.45)
            : height
        coords.push(T.MathUtils.clamp(x, -edge, edge), y, T.MathUtils.clamp(z, -edge, edge))
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    const faces: number[] = []
    for (let row = 0; row < count; row++)
      for (let col = 0; col < n - 1; col++) {
        const i = row * n + col
        faces.push(i, i + n, i + 1, i + 1, i + n, i + n + 1)
      }
    g.setIndex(faces)
    g.computeVertexNormals()
    add(g, color, 0, 0, 0)
    const surface = at(parts, parts.length - 1)
    const current = currents.get(surface)
    if (current && (color === water || color === 0xfffcdf)) {
      // Carry bank-to-bank position and distance along each bend into the shader.
      const channel = new T.BufferAttribute(new Float32Array(faces.length * 2), 2)
      surface.setAttribute('channel', channel)
      faces.forEach((index, i) => {
        channel.setXY(i, at(across, index % n), at(lengths, Math.floor(index / n)))
        const t = at(tangents, Math.floor(index / n))
        if (color === water) current.setXYZ(i, t.x, t.z, 0)
        else current.setXYZ(i, -t.z, t.x, 3)
      })
    }
    if (n > 2) {
      const colors = at(parts, parts.length - 1).getAttribute('color')
      const shades = (
        color === water
          ? [0xe2ffff, 0x9cd9ef, water, water, 0x9cd9ef, 0xe2ffff]
          : [0xd5ac74, pathTint, pathTint, 0xd5ac74]
      ).map((c) => new T.Color(c))
      for (let i = 0; i < colors.count; i++) {
        const c = at(shades, at(faces, i) % n)
        colors.setXYZ(i, c.r, c.g, c.b)
      }
    }
  }

  // South entrance, west playground, riverside lanes and bakery approach.
  strip(
    [
      [-10, 26],
      [-8, 20],
      [-5, 17],
      [-2, 14],
      [-0.7, 11],
      [0, 7],
    ],
    3,
    pathTint,
    0.008,
  )
  strip(
    [
      lotPoint(lots.cottage, 0.76, 2.92),
      lotPoint(lots.cottage, 0.76, 3.75),
      [-7.4, 14.85],
      [-5.7, 15.35],
      [-3.5, 15.3],
    ],
    1.65,
    pathTint,
    0.009,
  )
  strip(
    [
      [-2, 5],
      [-6.7, 4.4],
      [-8.3, 1],
      [-8, -4],
      [-9, -6],
      [-11.6, -7.8],
      [-13.1, -10.4],
      [-15.3, -12.4],
    ],
    2.15,
    pathTint,
    0.011,
  )
  strip(
    [
      [-9, -6],
      [-5, -7],
      [-2, -7.6],
      [1, -6.8],
      [4.5, -4.7],
      [8, -5.4],
    ],
    2.1,
    pathTint,
    0.012,
  )
  strip(
    [
      [0.8, 2],
      [3, -1.65],
      [5, -4.7],
    ],
    2.35,
    pathTint,
    0.014,
  )
  strip(
    [
      [3, 4.7],
      [8, 5.5],
      [12, 5.7],
      [16, 6.8],
      [21, 7],
      [26, 5],
    ],
    2.5,
    pathTint,
    0.015,
  )
  strip(
    [lotPoint(lots.bakery, 0, 1.86), lotPoint(lots.bakery, -0.28, 3.45), [12, 3.8], [11.8, 5.8]],
    1.65,
    pathTint,
    0.016,
  )
  collision.circle(-5.65, -9.65, 1.78)
  strip(river, 3.45, water, waterLevel)
  function slab(points: Point[], bottom: number, top: number, color: number) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)))
    const rim = palette.get(color) === 'grass' ? 0.055 : 0
    const solid = new T.ExtrudeGeometry(shape, {
      depth: top - bottom - 2 * rim,
      bevelEnabled: rim > 0,
      bevelThickness: rim,
      bevelSize: rim,
      bevelSegments: 3,
    })
    bottom += rim
    add(solid.rotateX(-Math.PI / 2), color, 0, bottom, 0)
  }
  // Fill the offshore side of the shore as well as its curved edge.
  for (let i = 1; i < coast.length; i++) {
    const [x, z] = at(coast, i - 1),
      [u, v] = at(coast, i)
    for (let k = 0; k <= 12; k++) {
      const depth = edge + z + ((v - z) * k) / 12
      collision.box(x + ((u - x) * k) / 12, -edge + depth / 2, 0.37, depth)
    }
  }
  slab([...coast, [-26, -26]], seaLevel - 0.04, seaLevel, 0x589fd7)
  add(seaGeometry(), OPEN_SEA, 0, 0, 0)
  strip(coast, 1.45, 0x86d7db, seaLevel + 0.008)
  strip(
    coast.map(([x, z]) => [x + 0.18, z + 0.52]),
    0.27,
    0xfffcdf,
    seaLevel + 0.017,
  )
  strip(inlet, 3.04, water, waterLevel + 0.002, true)
  for (const { level, outline } of terraces) {
    const h = level * rise
    slab(outline, h - rise - (level === 1 ? 1 : 0.01), h - 0.25, level % 2 ? 0xe4ab80 : 0xeab98f)
    slab(outline, h - 0.25, h - 0.14, 0xc88b5c)
    slab(outline, h - 0.14, h, level % 2 ? 0xb1d671 : 0xa4ce70)
  }
  const upper = 2 * rise
  strip(
    [
      [7.5, -13.55],
      [11, -13.35],
      [16, -12.6],
      [20, -12.6],
      [26, -11],
    ],
    1.85,
    0xafadaa,
    upper + 0.02,
  )
  place(stairs, () => {
    for (const { top, base } of flights) {
      const start = parts.length
      const depth = flightLength / 1.947
      slot('wood_stairs', 0, base, top + 1.933 * depth, 0, rise / 1.126, 2, depth)
      for (let i = 0; i < 10; i++) {
        const run = top + ((i + 0.5) * flightLength) / 10
        const h = tread(run)! - base
        box(oak, 0, base + h / 2, run, 2.8, h, flightLength / 10)
        if (i % 3 === 0)
          for (const x of [-1.29, 1.29]) box(wood, x, base + h + 0.35, run, 0.15, 0.75, 0.15)
      }
      mark('wood_stairs', start)
    }
  })

  // A single headwater flows into the first cascade.
  const crest = 4 * rise
  const source: Point[] = [
    [3.8, -edge],
    [3.6, -25],
    [2.45, -23.15],
    world(falls, 0, -3 * reach - 0.65),
  ]
  strip(source, 3.55, 0xe1ba8f, crest + 0.014)
  strip(source, 3.15, water, crest + 0.03)

  // All four reaches share a slanted axis. Each curtain lands in the next pool.
  place(falls, () => {
    collision.box(0, -6.4, 4.6, 13.6)
    for (let i = 0; i < 4; i++) {
      const h = (i + 1) * rise,
        z = -i * reach
      const length = i === 3 ? 1.42 : reach
      box(water, 0, h + 0.022, z - length / 2, 3.15, 0.055, length + 0.12)
      // Map the entire pool from bank to bank before rotating it into the village.
      const pool = at(parts, parts.length - 1)
      const vertices = pool.getAttribute('position')
      const channel = new T.BufferAttribute(new Float32Array(vertices.count * 2), 2)
      for (let j = 0; j < vertices.count; j++)
        channel.setXY(j, 0.5 + vertices.getX(j) / 3.15, vertices.getZ(j) + 4 * reach)
      pool.setAttribute('channel', channel)
      const drop = rise - (i === 0 ? waterLevel : 0)
      box(0x87cce8, 0, h - drop / 2, z + 0.055, 3.14, drop + 0.08, 0.18)
      for (let j = 0; j < 12; j++) {
        const x = -1.46 + j * 0.265
        ball(0xe5fbff, x, h - drop + 0.11, z + 0.22 + 0.09 * Math.sin(j), 0.19 + 0.055 * (j % 3))
      }
      for (const s of [-1, 1]) {
        const variation = Math.sin(i * 4 + s * 2)
        const start = parts.length
        slot('rock_10', s * 1.93, h - 1.18, z - 0.16, 0.22 * variation, 3.35, 1.8, 2.45)
        box(
          0xb6ac9e,
          s * 1.92,
          h - 0.38,
          z - 0.16,
          0.94,
          1.38,
          1.42,
          0.15 * s,
          0.12 * variation,
          0.12,
        )
        mark('rock_10', start)
        const foot = parts.length
        slot('rock_08', s * 1.89, h - drop - 0.12, z + 0.52, 1.5 + 0.32 * s, 2.6, 1, 0.94)
        slot('rock_08', s * 2.18, h - drop - 0.14, z + 1.24, 0.42 * variation, 1.43, 0.56, 0.73)
        if (i < 3)
          slot(
            'rock_08',
            s * 1.96,
            h - 0.38,
            z - 1.41,
            1.55 + 0.28 * s,
            1.8 + variation * 0.4,
            1,
            0.89,
          )
        box(
          0xcabda9,
          s * 1.89,
          h - drop + 0.35,
          z + 0.38,
          1.03,
          0.98,
          1.12,
          -0.23 * s,
          0.08 * s,
          0.13,
        )
        mark('rock_08', foot)
        collision.circle(s * 2.18, z + 1.24, 0.46)
      }
    }
  })
  for (const pose of bridges)
    place(pose, () => {
      const start = parts.length
      slot('bridge', 0, deck(0) - 0.483 * 1.35, 0, 0, 1.35, bridgeScale, 1.6)
      const { length, width, rail, post } = bridgeSize
      for (let i = -6; i <= 6; i++) {
        const t = (i * length) / 13,
          y = deck(t)
        box(i % 2 ? oak : 0xe5ae73, t, y - 0.08, 0, length / 13 - 0.004, 0.16, width)
        for (const s of [-rail, rail]) {
          if (i % 3 === 0) box(wood, t, y + 0.32, s, post, 0.79, post)
          box(wood, t, y + 0.61, s, length / 13 + 0.035, 0.12, 0.12)
        }
      }
      mark('bridge', start)
    })

  // Central square with tiered fountain and seating.
  disc(0xc5aa8c, 0, 0.025, 5, 5.15, 0.05)
  disc(stone, 0, 0.05, 5, 4.94, 0.025)
  finishes.set(at(parts, parts.length - 1), 'square')
  around(0, 0.0625, 5, () => {
    const fountainStart = parts.length
    slot('fountain', 0, 0.0625, 5, 0, FOUNTAIN_SCALE)
    collision.circle(0, 5, fountainRadius)
    disc(cream, 0, 0.235, 5, fountainRadius, 0.36)
    disc(water, 0, 0.42, 5, 1.37, 0.045)
    disc(cream, 0, 0.78, 5, 0.41, 0.77, 0.24)
    disc(cream, 0, 1.18, 5, 0.38, 0.25, 0.86)
    disc(water, 0, 1.32, 5, 0.76, 0.05)
    disc(0x9edff2, 0, 1.63, 5, 0.09, 0.67, 0.045)
    ball(0xb5eaff, 0, 1.96, 5, 0.11)
    mark('fountain', fountainStart)
  })
  function bench(x: number, z: number, angle: number) {
    around(x, surface(x, z), z, () => {
      const start = parts.length
      slot('bench', x, surface(x, z), z, angle)
      collision.box(x - 0.044 * Math.sin(angle), z - 0.044 * Math.cos(angle), 1.85, 0.76, angle)
      box(oak, x, 0.45, z, 1.95, 0.16, 0.62, angle)
      box(
        wood,
        x - 0.27 * Math.sin(angle),
        0.83,
        z - 0.27 * Math.cos(angle),
        1.95,
        0.52,
        0.12,
        angle,
      )
      for (const s of [-0.72, 0.72])
        box(wood, x + s * Math.cos(angle), 0.21, z - s * Math.sin(angle), 0.14, 0.42, 0.51, angle)
      mark('bench', start)
    })
  }
  for (const a of [-1.12, 0.48, 1.98, -2.68]) {
    bench(-4 * Math.sin(a), 5 - 4 * Math.cos(a), a)
    const x = -4.75 * Math.sin(a + 0.28),
      z = 5 - 4.75 * Math.cos(a + 0.28)
    around(x, surface(x, z), z, () => {
      const start = parts.length
      slot('streetlamp', x, surface(x, z), z, a)
      collision.circle(x, z, 0.2)
      disc(0x594d43, x, 1, z, 0.075, 2)
      box(0xffedab, x, 2.14, z, 0.31, 0.45, 0.31)
      add(new T.ConeGeometry(0.35, 0.28, 4), 0x594d43, x, 2.5, z)
      mark('streetlamp', start)
    })
  }

  // Dimensions are in each GLB's local coordinates. Keep the entrance clear
  // between the planters, even when the simplified preview is active.
  function building(kind: keyof typeof lots, y: number) {
    const start = parts.length
    const home = kind === 'cottage',
      shop = kind === 'bakery'
    const w = home ? 3.95 : shop ? 4.55 : 5.55,
      d = shop ? 3.25 : 3.04
    const door = home ? 0.74 : 0,
      front = shop ? 1.45 : 2.19
    slot(kind, 0, y, 0)
    collision.box(0, -0.08, w, d)
    collision.box(door, front - 0.31, home ? 2.2 : shop ? 1.25 : 2.5, 0.72)
    box(cream, 0, y + 1.38, 0, w, 2.76, d, 0, 0, 0.1)
    box(wood, 0, y + 0.19, 0, w + 0.06, 0.38, d + 0.06)
    if (!shop) box(cream, door, y + 1.32, 1.67, home ? 2.16 : 2.5, 2.64, 0.91)
    for (const side of [-1, 1]) {
      box(roof, side * w * 0.27, y + 3.22, 0, w * 0.66, 0.27, d + 0.87, 0, -side * 0.46, 0.095)
      const u = home ? -1.23 : side * (shop ? 1.38 : 2.04)
      if (!home || side < 0) {
        box(wood, u, y + 1.45, 1.59, 1.22, 1.34, 0.13)
        box(0x90bfca, u, y + 1.45, 1.68, 1.05, 1.18, 0.07)
        box(cream, u, y + 1.45, 1.74, 0.075, 1.18, 0.055)
        box(cream, u, y + 1.45, 1.74, 1.05, 0.08, 0.055)
        box(oak, u, y + 0.32, 1.91, 1.32, 0.5, 0.42)
        collision.box(u, 1.88, home ? 1.58 : 1.4, home ? 0.91 : 0.66)
      }
    }
    add(
      new T.CylinderGeometry(1, 1, d, 3).rotateX(-Math.PI / 2).scale(w / 1.732, 0.92, 1),
      cream,
      0,
      y + 3.02,
      0,
    )
    box(wood, door, y + 1.12, front, 1.2, 2.24, 0.16, 0, 0, 0.07)
    ball(0xffda66, door + 0.38, y + 1, front + 0.1, 0.085)
    if (shop) {
      box(stone, 0, y + 0.055, 1.73, 1.22, 0.11, 0.42)
      for (let i = -4; i <= 4; i++) {
        const c = i % 2 ? 0xff995a : 0xfff4d7
        add(new T.BoxGeometry(0.51, 0.16, 1.1).rotateX(0.32), c, i * 0.51, y + 2.56, 1.97)
        box(c, i * 0.51, y + 2.29, 2.43, 0.51, 0.32, 0.15, 0, 0, 0.07)
      }
      // The sign, barrel and outdoor seating are part of the bakery file.
      collision.box(-2.14, 2.64, 0.72, 0.42)
      collision.circle(2.71, 0.8, 0.42)
      box(wood, -2.14, y + 0.48, 2.64, 0.72, 0.96, 0.12)
      disc(wood, 2.71, y + 0.53, 0.8, 0.42, 1.06)
    } else {
      const end = home ? 3 : 2.78
      box(stone, door, y + 0.075, end - 0.31, 1.5, 0.15, 0.62)
      box(stone, door, y + 0.22, end - 0.47, 1.5, 0.16, 0.32)
    }
    if (home) {
      // The GLB already includes a fence. The opening is right of centre.
      for (const x of [-2.85, 2.85]) {
        collision.box(x, 0.52, 0.16, 5.05)
        box(oak, x, 0.39, 0.52, 0.16, 0.78, 5.05)
      }
      for (const [x, width] of [
        [-1.47, 2.86],
        [2.27, 1.28],
      ] as const) {
        collision.box(x, 3, width, 0.16)
        box(oak, x, 0.39, 3, width, 0.78, 0.16)
      }
      collision.box(-2.39, 0.33, 0.77, 0.82)
      collision.box(2.32, 2.19, 0.88, 0.85)
      box(wood, -2.39, 0.38, 0.33, 0.77, 0.76, 0.82)
      ball(leaf, 2.32, 0.35, 2.19, 0.45)
      box(wood, 1.22, y + 3.83, -0.65, 0.57, 1.65, 0.6)
    }
    if (kind === 'town_hall') {
      box(cream, 0, y + 4.58, 0.62, 1.6, 2.14, 1.6)
      add(new T.ConeGeometry(1.52, 1.15, 4).rotateY(Math.PI / 4), roof, 0, y + 6.22, 0.62)
      add(new T.CylinderGeometry(0.54, 0.54, 0.1, 24).rotateX(Math.PI / 2), wood, 0, y + 4.95, 1.46)
      add(
        new T.CylinderGeometry(0.47, 0.47, 0.1, 24).rotateX(Math.PI / 2),
        cream,
        0,
        y + 4.95,
        1.52,
      )
      box(wood, 0, y + 5.1, 1.6, 0.065, 0.32, 0.05)
      box(wood, 0.12, y + 4.95, 1.6, 0.25, 0.065, 0.05)
    }
    mark(kind, start)
  }
  fixed(lots.cottage, () => building('cottage', 0))
  fixed(lots.bakery, () => {
    building('bakery', 0)
    for (const [x, z, yaw] of [
      [1.66, 3.13, 0.18],
      [-3.65, 1.15, -0.6],
    ] as const) {
      const start = parts.length
      slot('cafe_set', x, 0.012, z, yaw, 1.08)
      for (const side of [-1, 0, 1]) {
        const u = x + 0.85 * side * Math.cos(yaw),
          v = z - 0.85 * side * Math.sin(yaw)
        const r = side ? 0.39 : 0.55,
          h = side ? 0.48 : 0.79
        collision.circle(u, v, r)
        disc(wood, u, h / 2, v, 0.09, h)
        disc(oak, u, h, v, r, 0.11)
      }
      mark('cafe_set', start)
    }
  })
  for (const [name, x, z] of [
    ['pot_daisy', -3.25, 7.8],
    ['pot_pink', 3.25, 7.8],
    ['pot_violet', -3.8, 4.6],
    ['pot_marigold', 2.75, 2.05],
    ['pot_primrose', 3.98, 5.3],
  ] as const) {
    around(x, 0.063, z, () => {
      slot(name, x, 0.063, z, x, 1.4)
      collision.circle(x, z, 0.38)
      const start = parts.length
      disc(oak, x, 0.25, z, 0.35, 0.39)
      mark(name, start)
    })
  }
  fixed(lots.town_hall, () => building('town_hall', upper), upper)
  fixed(
    [17, -14.65, -9],
    () => {
      const start = parts.length
      // Align the paving with the road, keeping the sign and bin outside the shelter.
      slot('bus_stop', 0, upper - 0.11, 0)
      collision.box(0, -0.18, 2.74, 1.13)
      for (const x of [-1.24, 1.24]) collision.box(x, 0.49, 0.25, 0.56)
      collision.circle(-1.6, 1.25, 0.12)
      collision.circle(1.707, -0.277, 0.24)
      collision.box(1.7, 0.566, 0.36, 0.57)
      box(0x70808a, 0, upper + 2.23, 0, 3.8, 0.27, 1.65, 0, 0, 0.13)
      for (const x of [-1.6, 1.6]) box(wood, x, upper + 1.1, -0.25, 0.13, 2.2, 0.13)
      box(oak, 0, upper + 0.52, -0.07, 3.2, 0.2, 0.6)
      box(0x74989e, 0, upper + 1.1, -0.63, 3.4, 1.95, 0.1)
      mark('bus_stop', start)
    },
    upper,
  )
  // Playground equipment opens onto the curved approach from the plaza.
  fixed(playground.swing, () => {
    const start = parts.length
    slot('swing', 0, 0, 0)
    collision.box(0, 0, 3.55, 1.79)
    for (const x of [-1.7, 1.7]) {
      for (const s of [-1, 1])
        add(new T.BoxGeometry(0.15, 2.85, 0.15).rotateX(s * 0.31), 0x458bab, x, 1.36, s * 0.43)
    }
    box(roof, 0, 2.7, 0, 3.9, 0.17, 0.2)
    for (const x of [-0.75, 0.75]) {
      for (const s of [-0.32, 0.32]) disc(wood, x + s, 1.6, 0, 0.036, 2.14)
      box(oak, x, 0.55, 0, 0.85, 0.14, 0.44)
    }
    mark('swing', start)
  })
  fixed(playground.slide, () => {
    const start = parts.length
    // Centre the offset ladder and chute along the diagonal play lane.
    slot('slide', -0.15, 0, 0, -Math.PI / 2, 0.83)
    collision.box(0.77, 0, 1.92, 0.96)
    collision.box(-0.95, 0, 1.54, 0.69)
    box(0xffbe38, 0, 1, 0, 3.4, 0.19, 1, 0, 0.54)
    for (const z of [-0.46, 0.46]) box(0x498aac, 1.4, 1, z, 0.13, 2.3, 0.13)
    for (let i = 1; i <= 5; i++) box(0x498aac, 1.4, 0.36 * i, 0, 0.12, 0.1, 0.98)
    mark('slide', start)
  })
  fixed(playground.sandpit, () => {
    const start = parts.length
    slot('sandbox', 0, 0, 0, 0, 0.97)
    collision.box(0, 0, 2.4, 2.4)
    box(0x729ac1, 0, 0.14, 0, 2.4, 0.28, 2.4, 0, 0, 0.12)
    box(sand, 0, 0.26, 0, 2.1, 0.1, 2.1)
    mark('sandbox', start)
  })
  fixed(playground.seesaw, () => {
    const start = parts.length
    slot('seesaw', 0, 0, 0, 0, 1.17)
    collision.box(0, 0, 3, 0.88)
    box(wood, 0, 0.27, 0, 0.44, 0.54, 0.55)
    box(roof, 0, 0.64, 0, 3.1, 0.13, 0.46, 0, 0.16)
    mark('seesaw', start)
  })
  bench(playground.bench[0], playground.bench[1], rad(playground.bench[2]))

  function tree(x: number, z: number, y: number, index: number) {
    around(x, y, z, () => {
      const start = parts.length
      const model = index % 2 ? 'orange_tree' : 'apple_tree'
      const scale = 1.22 + 0.11 * Math.cos(index * 4)
      slot(model, x, y, z, index * 2.4, scale)
      collision.circle(x, z, 0.29)
      disc(wood, x, y + 1, z, 0.29, 2, 0.18)
      ball(0x619737, x, y + 2.38, z, 1.21)
      ball(leaf, x - 0.39, y + 2.91, z + 0.2, 0.89)
      ball(0x91bf41, x + 0.52, y + 2.56, z + 0.38, 0.79)
      for (const a of [-1, 0.2, 1.4])
        ball(
          index % 2 ? 0xff9631 : 0xe85638,
          x + Math.sin(a) * 1.09,
          y + 2.27 + 0.24 * a,
          z + Math.cos(a) * 1.09,
          0.21,
        )
      mark(model, start)
    })
  }
  const orchard: Point[] = [
    [-18.5, -8],
    [-15.8, -5.3],
    [-11.35, -5.45],
    [-18.3, -3.1],
    [-18.65, 2.65],
    [-19, 5.9],
    [-16.9, 6.5],
    [-8.9, 7.9],
    [-7.3, 10.3],
    [-18.5, 14.4],
    [-15.4, 17.8],
    [4.3, 12.4],
    [1.3, 17.6],
    [13.9, 16.6],
    [18, 12],
    [18.5, 2.8],
    [18, -5.8],
    [12.7, -6.6],
    [4, -8.6],
    [-1.5, -9.4],
    [-6.4, -1.9],
  ]
  const groves: Point[] = [
    [-24, 6],
    [-21, 10],
    [-23, 15],
    [-19, 19],
    [-14, 22],
    [-5, 23],
    [1, 20],
    [6, 23],
    [7.6, 18],
    [18, 22],
    [21, 18],
    [24, 12],
    [22, 8.5],
    [23, 1],
    [21, -3],
    [-24, -8],
    [-21, -7.9],
    [-21, -3.6],
    [-16, -8.8],
    [-22, 0.5],
    [-5.7, -15],
    [-2.5, -19.1],
    [1.3, -11],
    [4.95, -13.7],
    [14.2, -16.2],
    [20, -9.6],
    [23.4, -12.5],
    [18.4, -17.8],
    [11.8, -21.9],
    [21, -20],
  ]
  for (const [i, [x, z]] of [...orchard, ...groves].entries()) tree(x, z, terraceHeight(x, z), i)
  for (const [x, z, k] of [
    [10.7, -24.7, 0.73],
    [16.7, -24.1, 1.18],
    [22, -22.8, 0.9],
    [24.2, -21, 0.69],
    [24, -17, 1],
    [15, -20.7, 0.85],
    [6, -18.5, 0.88],
    [-24, -3.8, 0.83],
    [-23, 20, 1],
    [23, 21, 0.8],
    [21, 13, 1],
  ] as const) {
    const y = terraceHeight(x, z)
    around(x, y, z, () => {
      const start = parts.length
      slot('pine', x, y, z, x * 0.57, 1.45 * k)
      collision.circle(x, z, 0.25 * k)
      disc(wood, x, y + 0.8 * k, z, 0.25 * k, 1.6 * k, 0.15 * k)
      for (let i = 0; i < 3; i++)
        add(
          new T.ConeGeometry((1.55 - i * 0.27) * k, 2.5 * k, 10),
          at([0x487f51, 0x56955b, 0x68a364], i),
          x,
          y + (2.15 + i * 0.9) * k,
          z,
        )
      mark('pine', start)
    })
  }
  for (const [x, z] of [
    [-23, -15.9],
    [-18, -15.3],
    [-10.2, -14.5],
  ] as const) {
    const start = parts.length
    const y = beachHeight(x, z)
    around(x, y, z, () => {
      slot('palm', x, y, z, x * 0.65, 1.22)
      collision.circle(x, z, 0.2)
      disc(oak, x, 1.5 + y, z, 0.2, 3, 0.12)
      for (let i = 0; i < 7; i++) {
        const a = (i * 2 * Math.PI) / 7
        box(
          0x79ac44,
          x + 0.75 * Math.cos(a),
          3 + y,
          z - 0.75 * Math.sin(a),
          2,
          0.18,
          0.55,
          a,
          -0.26,
          0.09,
        )
      }
      mark('palm', start)
    })
  }
  // The foot end points towards the water by the eastern palm.
  place([-13.4, -17.65, 208], () => {
    const start = parts.length
    const y = beachHeight(-13.4, -17.65) - 0.012
    slot('beach_lounger', 0, y, 0)
    collision.box(0, 0, 0.93, 1.98)
    box(oak, 0, y + 0.34, 0, 0.92, 0.12, 1.99)
    box(0xffefd2, 0, y + 0.42, 0.36, 0.68, 0.06, 1.18)
    add(new T.BoxGeometry(0.72, 0.09, 1.05).rotateX(0.79), 0xffefd2, 0, y + 0.76, -0.52)
    mark('beach_lounger', start)
  })
  // Each bend is a post. Follow the terrace edge and leave the stairhead open.
  function fenceRun(points: Point[], y: number, railsOnly = false) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = at(points, i - 1),
        [u, v] = at(points, i)
      const length = Math.hypot(u - x, v - z)
      const yaw = Math.atan2(z - v, u - x)
      const height = railsOnly ? 0.84 : 0.8
      place([(x + u) / 2, (z + v) / 2, T.MathUtils.radToDeg(yaw)], () => {
        const start = parts.length
        slot('fence', 0, y, 0, 0, height, length / 2)
        if (railsOnly) at(slots, slots.length - 1).railsOnly = true
        collision.box(0, 0, length + 0.12, 0.16)
        for (const h of [0.2, 0.68]) box(oak, 0, y + h * height, 0, length, 0.08, 0.07)
        for (const sign of [-1, 1])
          box(wood, (sign * length) / 2, y + height / 2, 0, 0.13, height, 0.13)
        if (!railsOnly)
          for (let j = -3; j <= 3; j++)
            box(
              oak,
              (j * length) / 8,
              y + height * 0.5,
              0.05,
              0.12,
              height * 0.84,
              0.06,
              0,
              0,
              0.025,
            )
        mark('fence', start)
      })
    }
  }
  fenceRun(
    [
      [3.55, -15.3],
      [3.22, -13.48],
      [3.69, -11.72],
      [5.4, -10.94],
      [6.87, -11.37],
      [7.96, -12.36],
    ],
    upper,
  )
  fenceRun(
    [
      [12.27, -11.96],
      [14.1, -11.28],
      [16, -11.18],
    ],
    upper,
  )
  // The playground uses open rails on the outside of the slide, with room to enter from the path.
  fenceRun(
    [
      [-11.8, -4.17],
      [-10.12, -3.84],
      [-9.21, -2.91],
      [-9.29, -1.5],
    ],
    0,
    true,
  )
  const hedges: Pose[] = [
    [-5.5, 1.9, -55],
    [2.8, 9.6, 33],
    [12.3, 12.1, 65],
    [-1.9, 18.15, 18],
    [12.6, 8.6, 41],
    [16, 10, -18],
    [5.4, -7.57, 10],
    [-21.9, -8.6, 2],
    [-8, 7, 42],
    [10.6, -6.2, -32],
    [-21, -5.1, 15],
    [2.6, -10, 25],
    [13, -8.7, -10],
    [21, -12, 35],
    [12, -21, 22],
    [-21, 4, -22],
    [5, 19, 55],
    [19, 14, 17],
  ]
  hedges.push(
    [18.5, -8.7, -5],
    [23.5, -7.2, -15],
    [-15.65, -7.38, 7],
    [-23.25, -1.05, 12],
    [7.4, -21.3, 8],
    [18.85, -20.55, -5],
    [3.1, -17.8, -25],
    [1.1, -14.45, 32],
  )
  for (const [index, pose] of hedges.entries())
    place(pose, () => {
      for (const i of [-1, 0, 1]) {
        const x = i * 0.72
        const name = i !== 0 ? 'foliage_06' : index % 2 ? 'foliage_12' : 'foliage_08'
        const y = terraceHeight(...world(pose, x, 0))
        const size = i === 0 ? (index % 2 ? 1.47 : 1.09) : 0.9 + 0.1 * Math.sin(index + i)
        slot(name, x, y, 0, index + i * 0.91, size)
        collision.circle(x, 0, i === 0 ? 0.46 : 0.39)
        const start = parts.length
        ball(0x629b46, x, y + 0.31, 0, i === 0 ? 0.46 : 0.39)
        if (!i) ball(index % 2 ? 0xff9eab : 0xffed93, x, y + 0.73, 0.11, 0.15)
        mark(name, start)
      }
    })

  // Pair stones with low flowers and grass. Only the stone blocks walking.
  const banks: Pose[] = [
    [5.7, 13.6, -28],
    [16.8, 19.2, 18],
    [-4.25, -0.3, 16],
    [-20.8, 5.3, -12],
    [22.3, -4.98, 12],
    [2.5, 22.5, 6],
  ]
  const gardens: Pose[] = [
    [-12.5, 4.1, 8],
    [-7.6, 10.5, -24],
    [14, 9.1, 17],
    [-17.9, 10.4, 32],
    [20.65, 15.52, 24],
    [-5.85, 12.35, 22],
  ]
  for (const [index, pose] of [...banks, ...gardens].entries()) {
    const large = index < banks.length
    const rock = large ? 'rock_03' : 'rock_12'
    const size = large ? 0.82 : 1
    const [x, z, angle] = pose
    const y = terraceHeight(x, z)
    slot(rock, x, y, z, rad(angle), size)
    const start = parts.length
    ball(0xafa89c, x, y + 0.14, z, large ? 0.56 : 0.4)
    if (large) {
      for (const side of [-1, 1]) {
        const [u, v] = world(pose, side * 0.66, 0.06)
        collision.circle(u, v, 0.28)
        ball(0xc3b8a9, u, y + 0.06, v, 0.28)
      }
    }
    collision.circle(x, z, large ? 0.57 : 0.45)
    mark(rock, start)
    const [fx, fz] = world(pose, large ? -0.57 : 0.65, large ? 0.79 : 0.36)
    slot(large ? 'flowers_15' : 'flowers_07', fx, terraceHeight(fx, fz), fz, rad(angle), 0.93)
    for (const side of [-1, 1]) {
      const [u, v] = world(pose, side * (large ? 0.93 : 0.62), side > 0 ? -0.4 : 0.39)
      slot('foliage_17', u, terraceHeight(u, v), v, index + side, 0.88)
    }
  }
  for (const [i, [x, z]] of (
    [
      [-16.2, 3.5],
      [-10.1, 3.55],
      [-17.1, -1.3],
      [-10.2, -4.3],
      [-6.25, 2.7],
      [5.45, 7.3],
      [7.1, -10.6],
      [13.7, -8.2],
      [-19.5, -7.5],
      [14.9, -18.3],
      [5.6, -22.7],
      [20.5, -22.6],
      [19.7, 4.7],
      [10.2, 3.4],
      [-4.6, 19.5],
      [0.88, 12.2],
    ] as Point[]
  ).entries()) {
    slot(i % 2 ? 'flowers_07' : 'flowers_15', x, terraceHeight(x, z), z, i * 0.81, 0.95)
    slot('foliage_17', x + 0.51, terraceHeight(x + 0.51, z - 0.24), z - 0.24, i * 0.68, 0.75)
  }

  for (const [x, z] of [
    [2.3, 10.86],
    [3.3, 10.4],
    [-3.8, 9.6],
    [-4.6, 8.9],
    [5.25, 3.37],
    [5.58, 2.87],
    [-4.4, 12.9],
    [-5.1, 13.2],
    [10.5, -6.6],
    [11.4, -6.5],
    [13.6, 4],
    [15.1, 4.2],
  ] as const) {
    slot('flowers_01', x, terraceHeight(x, z), z, x * 0.83, 0.85)
  }
  const wildflowers = ['flowers_02', 'flowers_04', 'flowers_05', 'flowers_08'] as const
  const meadow: Point[] = [
    [-16.9, 3.6],
    [-16.2, 4.2],
    [6.4, -11.2],
    [6.8, -9.94],
    [-17.8, -1.3],
    [-17.4, -0.65],
    [-10.85, -4.35],
    [-10.5, -4.97],
    [-16.84, 4.25],
    [-6.7, 1.42],
    [4.78, 7.54],
    [5.19, 8.05],
    [13.04, -8.1],
    [14.35, -8.6],
    [15.6, -18.2],
    [14.47, -17.55],
    [19.05, 4.98],
    [19.55, 5.48],
    [10.8, 3.02],
    [9.94, 2.67],
    [11.97, -6.66],
    [11.32, -5.85],
    [13.92, 4.43],
    [15.74, 4.52],
    [-5.84, 13.3],
    [-4.6, 13.75],
    [1.6, 12.27],
    [0.75, 12.92],
    [2.83, 11.46],
    [3.7, 11.03],
    [-4.36, 9.66],
    [-5.28, 8.7],
    [-18.9, -7.88],
    [-19.4, -8.34],
    [6.21, -21.79],
    [20.9, -23.29],
    [-10.68, 3.83],
    [-9.72, 4.13],
    [5.97, 13.01],
    [4.32, 14.34],
  ]
  meadow.forEach(([x, z], i) =>
    slot(at(wildflowers, i % 4), x, terraceHeight(x, z), z, i * 2.4, 0.72 + 0.17 * Math.sin(i)),
  )
  // 마을 경계를 따라 바깥 풀밭에 나무와 덤불을 심는다. 걸을 수 있는 곳의 끝을 알려 주기도 한다
  for (let i = 0; i < 120; i++) {
    const along = (i / 120) * SIZE * 4
    const side = Math.floor(along / SIZE)
    const t = (along % SIZE) - edge
    const out = 0.7 + 3.4 * ((i * 0.618) % 1) ** 1.4
    const [x, z] = [
      [t, edge + out],
      [edge + out, -t],
      [-t, -edge - out],
      [-edge - out, t],
    ][side] as Point
    if (shoreWidth(x, z) * 0.52 < out || onPassage(x, z, 0.9)) continue
    const names = ['apple_tree', 'foliage_06', 'foliage_12', 'orange_tree', 'foliage_08', 'pine'] as const
    const name = at(names, (i * 5 + Math.floor(i / 7)) % names.length)
    const tree = !name.startsWith('foliage')
    // 마을 안의 나무·덤불과 같은 크기 (나무는 m 기준이라 지도 단위로 바꾼다)
    const size = (name === 'pine' ? 1.3 * unit : tree ? 1.18 * unit : 1.05) + 0.12 * Math.sin(i * 1.9)
    slot(name, x, coastHeight(x, z) - 0.06, z, i * 2.1, size)
  }
  function bake(geometry: T.BufferGeometry[]) {
    const mesh = new T.Mesh(
      mergeGeometries(geometry),
      new T.MeshStandardMaterial({ vertexColors: true }),
    )
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  const village = new T.Group()
  const fallback = new Map<Model, T.Mesh>()
  const replaceable = new Set<T.BufferGeometry>()
  for (const [name, list] of placeholders) {
    list.forEach((g) => replaceable.add(g))
    const mesh = bake(list)
    fallback.set(name, mesh)
    village.add(mesh)
  }
  const surfaces = new Map<Finish, ReturnType<typeof bake>>()
  for (const kind of new Set(finishes.values())) {
    const layer = parts.filter((g) => finishes.get(g) === kind && !replaceable.has(g))
    if (!layer.length) continue
    if (kind === 'river')
      for (const g of layer) {
        g.setAttribute('current', currents.get(g)!)
        if (!g.hasAttribute('channel')) {
          const coords = new T.BufferAttribute(
            new Float32Array(g.getAttribute('position').count * 2),
            2,
          )
          for (let i = 0; i < coords.count; i++)
            coords.setXY(i, 0.5, g.getAttribute('position').getZ(i))
          g.setAttribute('channel', coords)
        }
      }
    const mesh = bake(layer)
    surfaces.set(kind, mesh)
    village.add(mesh)
  }
  village.add(bake(parts.filter((g) => !replaceable.has(g) && !finishes.has(g))))
  return { village, collision, slots, fallback, surfaces }
}
