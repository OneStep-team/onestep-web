import * as T from 'three'

import sheetUrl from '@/assets/images/character/player-sheet.webp'

/*
 * 아이 캐릭터: 3×3 스프라이트 시트를 카메라 쪽으로 세운 판에 그린다.
 * - 줄: 앞모습, 옆모습(오른쪽을 봄), 뒷모습
 * - 칸: 서 있기, 걷기 1, 걷기 2
 * 왼쪽으로 걸을 때는 옆모습을 좌우로 뒤집는다. 걷는 동안 살짝 통통 튀게 움직인다.
 */
const enum Row {
  Front = 0,
  Side = 1,
  Back = 2,
}

/** 캐릭터 키 (m). 주인공과 NPC 가 모두 이 키를 쓴다 (원래 알약 1.4m 보다 조금 작게) */
export const CHARACTER_HEIGHT = 1.3
const HEIGHT = CHARACTER_HEIGHT
/** 시트 한 칸의 가로세로 비 (258 × 399) */
const ASPECT = 258 / 399
/** 걷기 순서: 걷기1 → 서기 → 걷기2 → 서기 */
const CYCLE = [1, 0, 2, 0] as const
/** 1초에 넘기는 걸음 수 (달리면 빨라진다) */
const STEPS_PER_METRE = 2.6

export function createPlayerSprite(onReady: () => void) {
  const texture = new T.TextureLoader().load(sheetUrl, onReady)
  texture.colorSpace = T.SRGBColorSpace
  texture.repeat.set(1 / 3, 1 / 3)
  texture.anisotropy = 4

  const material = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.08,
    // 톤매핑은 끄고 안개와 환경 색조(setTint)로 날씨·시간대 밝기를 맞춘다
    toneMapped: false,
    fog: true,
  })
  const geometry = new T.PlaneGeometry(HEIGHT * ASPECT, HEIGHT).translate(0, HEIGHT / 2, 0)
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Player sprite'
  // 판은 카메라 방향으로만 돌린다 (위아래로는 기울이지 않는다)
  const holder = new T.Group()
  holder.add(mesh)

  let phase = 0
  let row = Row.Front
  let column = 0
  let mirrored = false

  function applyFrame() {
    texture.repeat.x = (mirrored ? -1 : 1) / 3
    texture.offset.set((column + (mirrored ? 1 : 0)) / 3, (2 - row) / 3)
  }
  applyFrame()

  return {
    object: holder,
    /**
     * 카메라와 캐릭터가 바라보는 방향으로 앞·옆·뒤 그림을 고른다.
     * @param cameraYaw 카메라가 캐릭터 주위를 도는 각 (카메라는 (sin, cos) 쪽에 있다)
     * @param heading 캐릭터가 바라보는 각 (player.rotation.y)
     */
    face(cameraYaw: number, heading: number) {
      holder.rotation.y = cameraYaw - heading
      // 캐릭터가 바라보는 쪽과 카메라 쪽, 화면 오른쪽 사이의 각을 잰다
      const lookX = -Math.sin(heading)
      const lookZ = -Math.cos(heading)
      const toCamera = lookX * Math.sin(cameraYaw) + lookZ * Math.cos(cameraYaw)
      const toRight = lookX * Math.cos(cameraYaw) - lookZ * Math.sin(cameraYaw)
      if (toCamera > 0.6) {
        row = Row.Front
        mirrored = false
      } else if (toCamera < -0.6) {
        row = Row.Back
        mirrored = false
      } else {
        row = Row.Side
        mirrored = toRight < 0
      }
      applyFrame()
    },
    /** 걸은 거리(m)만큼 걸음을 넘긴다. 0 이면 서 있는 모습으로 돌아간다 */
    step(metres: number) {
      if (metres <= 0) {
        phase = 0
        column = 0
        mesh.position.y = 0
      } else {
        phase = (phase + metres * STEPS_PER_METRE) % CYCLE.length
        column = CYCLE[Math.floor(phase) % CYCLE.length] ?? 0
        mesh.position.y = 0.035 * Math.abs(Math.sin(phase * Math.PI))
      }
      applyFrame()
    },
    /** 1인칭 줌인·줌아웃 중 주인공 스프라이트를 부드럽게 숨기거나 되돌린다 */
    setOpacity(opacity: number) {
      const clamped = T.MathUtils.clamp(opacity, 0, 1)
      material.opacity = clamped
      material.alphaTest = clamped > 0.9 ? 0.08 : 0.01
      mesh.visible = clamped > 0.01
    },
    /** 날씨·시간대 광원에 맞춰 스프라이트 곱셈 색을 바꾼다 */
    setTint(hex: number) {
      material.color.setHex(hex)
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      texture.dispose()
    },
  }
}
