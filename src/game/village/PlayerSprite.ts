import * as T from 'three'

import sheetUrl from '@/assets/images/character/player-sheet.webp'

import { type Character, loadCharacter } from './Character'
import { disposeMesh } from './Models'

/*
 * 아이 캐릭터: 3D 모델(public/models/characters/player.glb)로 서 있다.
 * 모델을 받기 전이나 받지 못했을 때는 3×3 스프라이트 시트를 카메라 쪽으로 세운 판에 그린다.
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
/** 3D 모델이 몸을 돌리는 빠르기 (클수록 빨리 돈다) */
const TURN_SPEED = 14
/** 손 흔들기가 끝나기 전에 서 있는 동작으로 넘어가기 시작하는 시간 (초) */
const WAVE_BLEND = 0.25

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
  const object = new T.Group()
  object.add(holder)

  let model: Character | null = null
  let disposed = false
  let opacity = 1
  /** 바라보는 각과 3D 모델이 지금 향한 각 (player.rotation.y 기준) */
  let heading = 0
  let facing: number | null = null
  let walking = false
  /** 손 흔들기가 끝날 때까지 남은 시간 (초) */
  let waving = 0
  let last = 0
  loadCharacter('player')
    .then((loaded) => {
      if (disposed) {
        disposeMesh(loaded.scene)
        return
      }
      model = loaded
      model.play('Idle')
      model.tint(material.color)
      model.fade(opacity)
      object.add(model.scene)
      mesh.visible = false
      turn(0)
      onReady()
    })
    .catch((error: unknown) => console.warn('주인공 모델을 불러오지 못해 그림으로 보여 줍니다', error))

  /** 바라보는 쪽으로 부드럽게 돌아선다. 모델 정면은 +Z 이고 주인공은 -Z 를 본다 */
  function turn(dt: number) {
    if (facing === null) {
      facing = heading
    }
    const left = Math.atan2(Math.sin(heading - facing), Math.cos(heading - facing))
    facing += left * Math.min(1, dt * TURN_SPEED)
    if (model) {
      model.scene.rotation.y = facing - heading + Math.PI
    }
  }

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
    object,
    /**
     * 카메라와 캐릭터가 바라보는 방향으로 앞·옆·뒤 그림을 고른다.
     * @param cameraYaw 카메라가 캐릭터 주위를 도는 각 (카메라는 (sin, cos) 쪽에 있다)
     * @param playerYaw 캐릭터가 바라보는 각 (player.rotation.y)
     */
    face(cameraYaw: number, playerYaw: number) {
      heading = playerYaw
      turn(0)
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
    /** 서 있는 동안의 숨쉬기 (초 단위 시간). 걷는 동안은 step 이 움직인다 */
    animate(seconds: number) {
      const dt = Math.min(0.1, seconds - last)
      last = seconds
      if (!walking) {
        if (waving > 0) {
          waving -= dt
          if (waving <= 0) {
            model?.play('Idle')
          }
        }
        turn(dt)
        model?.mixer.update(dt)
      }
    },
    /** 서 있을 때 손을 들어 한 번 흔든다. 걷기 시작하면 바로 멈추고, 흔드는 중에는 다시 시작하지 않는다 */
    wave() {
      if (model && !walking && waving <= 0) {
        waving = model.duration('Wave') - WAVE_BLEND
        model.play('Wave')
      }
    },
    /** dt 초 동안 걸은 거리(m)만큼 걸음을 넘긴다. 0 이면 서 있는 모습으로 돌아간다 */
    step(metres: number, dt = 0) {
      walking = metres > 0
      if (walking) {
        waving = 0
      }
      if (model) {
        model.play(walking ? 'Walk' : waving > 0 ? 'Wave' : 'Idle')
        turn(dt)
        // 빨리 움직일수록 발을 빨리 구른다 (걷기 3m/s, 달리기 5m/s)
        model.mixer.update(walking && dt > 0 ? dt * (0.9 + 0.27 * (metres / dt)) : dt)
      }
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
    setOpacity(value: number) {
      const clamped = T.MathUtils.clamp(value, 0, 1)
      opacity = clamped
      if (model) {
        model.fade(clamped)
        return
      }
      material.opacity = clamped
      material.alphaTest = clamped > 0.9 ? 0.08 : 0.01
      mesh.visible = clamped > 0.01
    },
    /** 날씨·시간대 광원에 맞춰 스프라이트 곱셈 색을 바꾼다 */
    setTint(hex: number) {
      material.color.setHex(hex)
      model?.tint(material.color)
    },
    dispose() {
      disposed = true
      if (model) {
        model.mixer.stopAllAction()
        disposeMesh(model.scene)
      }
      geometry.dispose()
      material.dispose()
      texture.dispose()
    },
  }
}
