import * as T from 'three'

import jiyuUrl from '@/assets/images/character/npc-jiyu.webp'
import minsuUrl from '@/assets/images/character/npc-minsu.webp'

import type { TimeOfDay, WeatherType } from '@/types/game'
import type { Collision } from './Collision'
import { characterTint } from './Daylight'
import { CHARACTER_HEIGHT } from './PlayerSprite'
import { metresPerUnit, unit } from './Terrain'
import { surface } from './Village'

/*
 * 마을 NPC. 앞모습 그림 한 장을 늘 카메라 쪽으로 세워 두고, 숨 쉬듯 살짝 움직인다.
 * 서버의 장소 목록(GET /api/game/places)과는 modelKey(npc_minsu 등)로 이어진다.
 */
export interface NpcDefinition {
  /** 서버 GameNpc.modelKey 와 같다 */
  modelKey: string
  /** 서버에서 이름을 받기 전에 쓰는 이름 */
  name: string
  /** 마을 지도 단위 좌표 [x, z] */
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

export function createNpcs(collision: Collision, onReady: () => void) {
  const group = new T.Group()
  group.name = 'NPCs'
  const loader = new T.TextureLoader()
  const actors = ACTORS.map((npc, i) => {
    const texture = loader.load(npc.image, (loaded) => {
      // 그림 비율대로 폭을 맞춘다 (키는 주인공과 같다)
      const image = loaded.image as HTMLImageElement
      sprite.scale.set((CHARACTER_HEIGHT * image.width) / image.height, CHARACTER_HEIGHT, 1)
      onReady()
    })
    texture.colorSpace = T.SRGBColorSpace
    const material = new T.SpriteMaterial({
      map: texture,
      transparent: npc.modelKey !== null,
      alphaTest: 0.08,
      toneMapped: false,
      fog: true,
    })
    const sprite = new T.Sprite(material)
    sprite.center.set(0.5, 0)
    sprite.scale.set(CHARACTER_HEIGHT * 0.66, CHARACTER_HEIGHT, 1)
    const holder = new T.Group()
    holder.scale.setScalar(unit)
    const [x, z] = npc.position
    holder.position.set(x, surface(x, z), z)
    holder.add(sprite)
    group.add(holder)
    collision.circle(x, z, 0.3 * unit)
    return {
      modelKey: npc.modelKey,
      position: npc.position,
      holder,
      sprite,
      texture,
      material,
      phase: i * 1.7,
    }
  })

  const head = new T.Vector3()
  return {
    group,
    /** 숨쉬기 움직임 (초 단위 시간) */
    animate(seconds: number) {
      for (const actor of actors) {
        const breath = Math.sin(seconds * 2.1 + actor.phase)
        actor.sprite.position.y = 0.012 * (breath + 1)
        actor.sprite.scale.y = CHARACTER_HEIGHT * (1 + 0.012 * breath)
      }
    },
    /** NPC 머리 위 점 (월드 좌표, m). 이름표 위치를 잡을 때 쓴다 */
    headOf(index: number, target = head) {
      const actor = actors[index]
      if (!actor) {
        return null
      }
      const [x, z] = actor.position
      return target
        .set(x, actor.holder.position.y + CHARACTER_HEIGHT * unit + 0.1 * unit, z)
        .multiplyScalar(metresPerUnit)
    },
    /** NPC 발밑 월드 좌표 (m). 1인칭 대화 카메라 기준점으로 쓴다 */
    positionOf(modelKey: string, target = new T.Vector3()) {
      const actor = actors.find((item) => item.modelKey === modelKey)
      if (!actor) {
        return null
      }
      const [x, z] = actor.position
      return target.set(x, actor.holder.position.y, z).multiplyScalar(metresPerUnit)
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
      return NPCS.map(({ position }) => {
        const [x, z] = position
        return Math.hypot(player.x - x, player.z - z) * metresPerUnit
      })
    },
    dispose() {
      for (const actor of actors) {
        actor.texture.dispose()
        actor.material.dispose()
      }
    },
  }
}
