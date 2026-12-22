import * as T from 'three'

import jiyuUrl from '@/assets/images/character/npc-jiyu.webp'
import minsuUrl from '@/assets/images/character/npc-minsu.webp'

import type { TimeOfDay, WeatherType } from '@/types/game'
import type { Collision } from './Collision'
import { characterTint } from './Daylight'
import { CHARACTER_HEIGHT } from './PlayerSprite'
import { metresPerUnit, unit } from './Terrain'
import { surface } from './Village'
import { createWanderer } from './Wander'

/*
 * 마을 NPC. 앞모습 그림 한 장을 세워 두고 바라보는 방향으로 몸을 돌리며, 숨 쉬듯 살짝 움직인다.
 * 모두 자기 자리 주변을 돌아다니고, 대화할 수 있는 NPC 는 더 좁게 움직인다 (Wander.ts).
 * 서버의 장소 목록(GET /api/game/places)과는 modelKey(npc_minsu 등)로 이어진다.
 */
export interface NpcDefinition {
  /** 서버 GameNpc.modelKey 와 같다 */
  modelKey: string
  /** 서버에서 이름을 받기 전에 쓰는 이름 */
  name: string
  /** 돌아다니는 중심. 마을 지도 단위 좌표 [x, z] */
  position: [x: number, z: number]
  image: string
}

export const NPCS: readonly NpcDefinition[] = [
  // 놀이터: 미끄럼틀·그네·모래놀이터 사이 빈터
  { modelKey: 'npc_minsu', name: '민수', position: [-12.9, -0.9], image: minsuUrl },
  // 빵집: 가게 앞 테라스 옆
  { modelKey: 'npc_jiyu', name: '지유', position: [11.4, 2.6], image: jiyuUrl },
]

/** 새로고침으로 바로 대화 화면에 들어올 때 쓰는 기본 정면 방향 (NPC → 카메라, XZ) */
export const DEFAULT_NPC_FRONT_DIR: Record<string, readonly [number, number]> = {
  npc_minsu: [0.73, 0.68],
  npc_jiyu: [-0.64, 0.77],
}

const VILLAGER_IMAGES = import.meta.glob<string>('@/assets/images/character/villagers/*.webp', {
  eager: true,
  import: 'default',
})

/** 마을 주민: 대화는 아직 없고, 마을을 채우는 이웃이다 (그림 파일 이름, 마을 지도 단위 좌표 [x, z]) */
const VILLAGERS: readonly (readonly [key: string, x: number, z: number])[] = [
  // 분수 광장 벤치 옆 할머니·할아버지
  ['grandma', -3.6, 1.73],
  ['grandpa', -2.59, 0.41],
  // 남쪽 입구와 큰길
  ['guardian', 1, 15.5],
  ['kid_hoodie', 0.85, 9.98],
  ['doctor', 5, 10],
  // 오두막 정원과 우편배달부
  ['gardener', -8.62, 8.92],
  ['mail', -8, 13.5],
  ['kid_pigtail', -6, 6],
  // 윗마을: 시청 앞 사서, 버스 정류장 경찰관
  ['librarian', 7, -13],
  ['police', 15, -13],
  // 빵집 테라스 바리스타
  ['barista', 15, 3.5],
  // 시냇가 화가와 광장 동쪽 아이
  ['painter', 3.82, -2.82],
  ['kid_star', 6.5, 5.25],
  // 놀이터 아이들
  ['kid_bow', -10.54, 3.19],
  ['kid_braid', -16.65, 1.48],
  ['kid_bun', -8.81, -3.96],
  // 바닷가
  ['kid_bottle', -14, -14],
  ['kid_vest', -17, -15.5],
]

/** 그리는 순서: 대화할 수 있는 NPC 가 먼저 온다 (headOf·distances 의 번호는 NPCS 와 같다) */
const ACTORS = [
  ...NPCS.map((npc) => ({ modelKey: npc.modelKey as string | null, position: npc.position, image: npc.image })),
  ...VILLAGERS.flatMap(([key, x, z]) => {
    const image = VILLAGER_IMAGES[`/src/assets/images/character/villagers/${key}.webp`]
    return image ? [{ modelKey: null as string | null, position: [x, z] as [number, number], image }] : []
  }),
]

/** 이 거리(m) 안에 들어오면 대화할 수 있다 */
export const TALK_DISTANCE = 3

/** 자기 자리에서 돌아다니는 최대 거리 (m) */
const NPC_ROAM = 0.8
const VILLAGER_ROAM = 1.8
/** 주민은 주인공이 이만큼 (m) 다가오면 멈춘다 */
const VILLAGER_STOP = 1.5

/**
 * 카메라 정면에서 몸을 돌리는 최대 각.
 * shortcut: 앞모습 그림뿐이라 뒤에서 봐도 얼굴이 보인다, 3D 모델로 바꾸면 facing 을 그대로 쓴다
 */
const MAX_TURN = T.MathUtils.degToRad(55)

export function createNpcs(collision: Collision, onReady: () => void) {
  const group = new T.Group()
  group.name = 'NPCs'
  const loader = new T.TextureLoader()
  const geometry = new T.PlaneGeometry().translate(0, 0.5, 0)
  const actors = ACTORS.map((npc, i) => {
    const texture = loader.load(npc.image, (loaded) => {
      // 그림 비율대로 폭을 맞춘다 (키는 주인공과 같다)
      const image = loaded.image as HTMLImageElement
      sprite.scale.set((CHARACTER_HEIGHT * image.width) / image.height, CHARACTER_HEIGHT, 1)
      onReady()
    })
    texture.colorSpace = T.SRGBColorSpace
    const material = new T.MeshBasicMaterial({
      map: texture,
      transparent: npc.modelKey !== null,
      alphaTest: 0.08,
      toneMapped: false,
      fog: true,
    })
    const sprite = new T.Mesh(geometry, material)
    sprite.scale.set(CHARACTER_HEIGHT * 0.66, CHARACTER_HEIGHT, 1)
    const holder = new T.Group()
    holder.scale.setScalar(unit)
    const [x, z] = npc.position
    holder.position.set(x, surface(x, z), z)
    holder.add(sprite)
    group.add(holder)
    const [frontX, frontZ] = DEFAULT_NPC_FRONT_DIR[npc.modelKey ?? ''] ?? [0, 1]
    // 대화 NPC 는 말을 걸 수 있는 동안 멈춰 있어야 대화 카메라가 어긋나지 않는다
    const wanderer = npc.modelKey
      ? createWanderer(npc.position, collision, NPC_ROAM, TALK_DISTANCE)
      : createWanderer(npc.position, collision, VILLAGER_ROAM, VILLAGER_STOP)
    wanderer.heading = Math.atan2(frontX, frontZ)
    return {
      modelKey: npc.modelKey,
      holder,
      sprite,
      texture,
      material,
      phase: i * 1.7,
      wanderer,
      /** 바라보는 각 (0 이면 +Z) */
      facing: wanderer.heading,
      /** 이번에 걷기 시작한 뒤 걸은 거리 (m) */
      stride: 0,
    }
  })

  const head = new T.Vector3()
  let last = 0
  return {
    group,
    /** 숨쉬기와 주민 걷기 (초 단위 시간, 주인공의 지도 단위 좌표) */
    animate(seconds: number, player: T.Vector3) {
      // 화면을 떠났다 돌아와도 한 번에 멀리 가지 않게 한다
      const dt = Math.min(0.1, seconds - last)
      last = seconds
      for (const actor of actors) {
        const breath = Math.sin(seconds * 2.1 + actor.phase)
        actor.sprite.position.y = 0.012 * (breath + 1)
        actor.sprite.scale.y = CHARACTER_HEIGHT * (1 + 0.012 * breath)
        const { wanderer } = actor
        const metres = wanderer.update(dt, player)
        actor.stride = wanderer.walking ? actor.stride + metres : 0
        // 걷는 그림이 없어서 주인공처럼 통통 튀는 것으로 걸음을 보여 준다
        actor.sprite.position.y += 0.035 * Math.abs(Math.sin(actor.stride * 2.6 * Math.PI))
        actor.holder.position.set(wanderer.x, wanderer.y, wanderer.z)
        // 가까운 쪽으로 부드럽게 돌아선다
        const turn = wanderer.heading - actor.facing
        actor.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8)
      }
    },
    /** 그리기 직전에 카메라에서 본 몸 방향을 맞춘다 (카메라는 월드 좌표, m) */
    face(camera: T.Vector3) {
      for (const { holder, sprite, facing } of actors) {
        const toCamera = Math.atan2(
          camera.x - holder.position.x * metresPerUnit,
          camera.z - holder.position.z * metresPerUnit,
        )
        sprite.rotation.y = toCamera + MAX_TURN * Math.sin(facing - toCamera)
      }
    },
    /** NPC 머리 위 점 (월드 좌표, m). 이름표 위치를 잡을 때 쓴다 */
    headOf(index: number, target = head) {
      const actor = actors[index]
      if (!actor) {
        return null
      }
      target.copy(actor.holder.position)
      target.y += (CHARACTER_HEIGHT + 0.1) * unit
      return target.multiplyScalar(metresPerUnit)
    },
    /** NPC 발밑 월드 좌표 (m). 1인칭 대화 카메라 기준점으로 쓴다 */
    positionOf(modelKey: string, target = new T.Vector3()) {
      const actor = actors.find((item) => item.modelKey === modelKey)
      if (!actor) {
        return null
      }
      return target.copy(actor.holder.position).multiplyScalar(metresPerUnit)
    },
    /** NPC 를 원래 자리로 되돌린다 */
    goHome(modelKey: string) {
      const actor = actors.find((item) => item.modelKey === modelKey)
      if (actor) {
        actor.wanderer.goHome()
        actor.holder.position.set(actor.wanderer.x, actor.wanderer.y, actor.wanderer.z)
      }
    },
    /** 대화 진입·종료 시 3D NPC 스프라이트만 부드럽게 숨기거나 되돌린다 */
    setOpacity(modelKey: string, opacity: number) {
      const actor = actors.find((item) => item.modelKey === modelKey)
      if (!actor) {
        return
      }
      const clamped = T.MathUtils.clamp(opacity, 0, 1)
      actor.material.opacity = clamped
      actor.material.alphaTest = clamped > 0.9 ? 0.08 : 0.01
      actor.sprite.visible = clamped > 0.01
    },
    /** 실시간 날씨·시간대 광원에 맞춰 NPC·주민 스프라이트 밝기·색조를 바꾼다 */
    setAtmosphere(weather: WeatherType, timeOfDay: TimeOfDay) {
      const { spriteColor } = characterTint(weather, timeOfDay)
      for (const actor of actors) {
        actor.material.color.setHex(spriteColor)
      }
    },
    /** 주인공(지도 단위 좌표)과 각 NPC 사이 거리 (m) */
    distances(player: T.Vector3) {
      return NPCS.map((_, i) => {
        const { x, z } = actors[i]!.holder.position
        return Math.hypot(player.x - x, player.z - z) * metresPerUnit
      })
    },
    dispose() {
      geometry.dispose()
      for (const actor of actors) {
        actor.texture.dispose()
        actor.material.dispose()
      }
    },
  }
}
