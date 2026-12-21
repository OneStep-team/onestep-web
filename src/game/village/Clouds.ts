import * as T from 'three'

import { SIZE } from './Terrain'

/*
 * 섬 둘레에 떠 있는 뭉게구름. 그림 파일 없이 캔버스로 그린 한 장을 여러 번 쓴다.
 * 항상 카메라를 보는 스프라이트라서 걷기·지도 시점 모두에서 자연스럽다.
 */
function paintCloud() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D canvas is not available')
  }
  // 아래는 평평하고 위로 몽글몽글한 덩어리
  const puffs: [x: number, y: number, r: number][] = [
    [120, 170, 62],
    [190, 135, 82],
    [270, 115, 98],
    [350, 140, 78],
    [410, 172, 54],
    [235, 180, 70],
    [320, 182, 66],
  ]
  for (const [x, y, r] of puffs) {
    const g = ctx.createRadialGradient(x, y - r * 0.25, r * 0.15, x, y, r)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.62, 'rgba(250,252,255,0.96)')
    g.addColorStop(1, 'rgba(236,244,252,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // 아래쪽에 옅은 하늘색 그늘
  ctx.globalCompositeOperation = 'source-atop'
  const shade = ctx.createLinearGradient(0, 90, 0, 240)
  shade.addColorStop(0, 'rgba(200,225,248,0)')
  shade.addColorStop(1, 'rgba(184,214,243,0.55)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 512, 256)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export function createClouds() {
  const texture = paintCloud()
  const material = new T.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  })
  const group = new T.Group()
  group.name = 'Clouds'
  const count = 20
  for (let i = 0; i < count; i++) {
    // 고른 각도에 섞어 놓되, 매번 같은 자리에 둔다
    const angle = i * 2.39996
    // 섬 앞쪽(카메라 쪽) 구름은 밑동 높이에만 둬서 마을을 가리지 않게 한다
    const front = Math.sin(angle) > 0.2
    const ring =
      SIZE * (front ? 0.7 + (0.3 * ((i * 7) % 11)) / 11 : 1 + (0.5 * ((i * 7) % 11)) / 11)
    const y = front ? -22 - ((i * 5) % 9) * 1.5 : -24 + ((i * 3) % 13) * 2.2
    const width = 15 + ((i * 13) % 7) * 2.6
    const cloud = new T.Sprite(material)
    cloud.position.set(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
    cloud.scale.set(width, width / 2, 1)
    group.add(cloud)
  }
  return {
    clouds: group,
    /** 시간대·날씨에 맞춰 구름 색과 투명도를 조절한다 */
    setTint(hex: number, opacity: number) {
      material.color.setHex(hex)
      material.opacity = opacity
    },
    dispose() {
      material.dispose()
      texture.dispose()
    },
  }
}
