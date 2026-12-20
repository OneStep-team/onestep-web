import * as T from 'three'
import { at } from './Guard'

// Paint once at startup. Coordinates are in metres, including across adjacent lots.
export type Finish = 'grass' | 'soil' | 'river' | 'cliff' | 'square'

function paint(kind: Finish) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  let seed = 7842
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  ctx.fillStyle = kind === 'river' ? '#aac9da' : '#eeeeea'
  ctx.fillRect(0, 0, 512, 512)
  function dab(x: number, y: number, w: number, h: number, angle: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, angle, 0, 2 * Math.PI)
    ctx.fill()
  }
  if (kind === 'square') {
    ctx.fillStyle = '#aa998d'
    ctx.fillRect(0, 0, 512, 512)
    ctx.translate(256, 256)
    ctx.lineCap = 'round'
    ctx.lineWidth = 20
    for (let r = 13; r < 256; r += 22) {
      const step = (Math.PI * 2) / Math.round(r * 0.145)
      for (let i = 0; i < Math.round(r * 0.145); i++) {
        const a = i * step + r
        ctx.strokeStyle = at(['#faf3ef', '#ede6e4', '#e4dddd', '#f5eeea'], Math.floor(random() * 4))
        ctx.beginPath()
        ctx.arc(0, 0, r, a + 10 / r, a + step - 10 / r)
        ctx.stroke()
      }
    }
  } else if (kind === 'cliff') {
    for (let x = 0; x < 512; x += 64) {
      const shade = ctx.createLinearGradient(x, 0, x + 64, 0)
      for (const [i, c] of ['#ba9e88', '#e6d6c8', '#fffbf7', '#f9efe5', '#cebaaf'].entries())
        shade.addColorStop(at([0, 0.06, 0.25, 0.85, 1], i), c)
      ctx.fillStyle = shade
      ctx.fillRect(x, 0, 64, 512)
    }
  } else {
    const wet = kind === 'river'
    // Wrap broad patches at tile boundaries.
    for (let i = 0; i < 85; i++) {
      const x = random() * 512,
        y = random() * 512,
        w = 15 + random() * 55,
        h = wet ? 5 : 35
      for (const u of [x, x < 256 ? x + 512 : x - 512])
        for (const v of [y, y < 256 ? y + 512 : y - 512])
          dab(u, v, w, h, 0, i % 2 ? '#ffffff32' : '#64845012')
    }
    for (let i = 0; i < (wet ? 135 : 1150); i++) {
      const x = random() * 512,
        y = random() * 512,
        s = 0.5 + random() * 1.5
      if (wet) {
        dab(x, y, s * 6, s * 0.88, -0.05, '#ffffffaa')
        if (i % 5 === 0) dab(x + 6, y + 4, 3, 1, 0, '#ffffff')
      } else if (kind === 'grass' && i % 3 === 0) {
        for (const a of [-0.7, 0, 0.7])
          dab(x + 4 * a, y, 1.35, s * 3, -a, i % 2 ? '#71884448' : '#ffffbfbb')
      } else dab(x, y, s * 1.8, s, random(), i % 2 ? '#916a4240' : '#ffffff92')
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

export function finishTerrain(
  ground: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>,
  surfaces: Map<Finish, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>,
) {
  const maps = new Map<Finish, T.Texture>()
  function apply(kind: Finish, mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) {
    if (!maps.has(kind)) maps.set(kind, paint(kind))
    mesh.material.map = maps.get(kind)!
    const g = mesh.geometry,
      p = g.getAttribute('position')
    const uv = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = mesh === ground ? -p.getY(i) : p.getZ(i)
      if (kind === 'square') {
        uv[2 * i] = 0.5 + x / 10
        uv[2 * i + 1] = 0.5 + (z - 5) / 10
      } else if (kind === 'cliff') {
        uv[2 * i] = (Math.abs(g.getAttribute('normal').getX(i)) > 0.7 ? z : x) / 7
        uv[2 * i + 1] = p.getY(i) / 2
      } else {
        uv[2 * i] = x / 7
        uv[2 * i + 1] = z / 7
      }
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  }
  apply('grass', ground)
  surfaces.forEach((mesh, kind) => apply(kind, mesh))
  return () => maps.forEach((map) => map.dispose())
}
