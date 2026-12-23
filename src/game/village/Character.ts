import * as T from 'three'

import { characterUrl, createLoader } from './Assets'

/* 뼈대와 동작이 든 3D 캐릭터(GLB). 주인공과 NPC·주민이 함께 쓴다 */
export type Clip = 'Idle' | 'Walk' | 'Wave'

/** GLB 캐릭터를 불러온다. 정면이 +Z, 원점이 발밑, 키가 1.3m 라서 크기와 방향을 바꾸지 않고 쓴다 */
export async function loadCharacter(key: string) {
  const { scene, animations } = await (await createLoader()).loadAsync(characterUrl(key))
  const mixer = new T.AnimationMixer(scene)
  const actions = new Map(animations.map((clip) => [clip.name, mixer.clipAction(clip)]))
  const materials: T.MeshStandardMaterial[] = []
  scene.traverse((object) => {
    if (object instanceof T.Mesh && object.material instanceof T.MeshStandardMaterial) {
      // 부위별 거칠기(roughnessMap)는 살려 머리·신발·눈에만 은은한 윤기가 돌게 한다
      const { map, roughnessMap, opacity, transparent } = object.material
      object.material.dispose()
      object.material = new T.MeshStandardMaterial({
        map,
        emissiveMap: map,
        roughnessMap,
        envMapIntensity: 0,
        toneMapped: false,
        // 안경알처럼 비치는 부분은 뒤의 얼굴이 보이게 그린다
        opacity,
        transparent,
        depthWrite: !transparent,
      })
      object.material.userData.opacity = opacity
      materials.push(object.material)
    }
  })
  let current: T.AnimationAction | undefined
  return {
    scene,
    mixer,
    /** 동작 한 번의 길이 (초). 없는 동작이면 0 */
    duration: (name: Clip) => actions.get(name)?.getClip().duration ?? 0,
    /**
     * 그림 주민과 밝기·색조를 맞춘다. 대부분은 텍스처 색 그대로 내고 (emissive),
     * 나머지만 마을 조명을 받아 해를 등져도 까맣게 되지 않는다
     */
    tint(color: T.Color) {
      for (const material of materials) {
        material.emissive.copy(color).multiplyScalar(0.84)
        material.color.copy(color).multiplyScalar(0.12)
      }
    },
    /** 대화 화면으로 들어가고 나올 때 서서히 숨기거나 되돌린다 */
    fade(opacity: number) {
      scene.visible = opacity > 0.01
      for (const material of materials) {
        // 다 보일 때는 불투명으로 그려 앞뒤 면이 뒤집혀 보이지 않게 한다
        const base: number = material.userData.opacity
        const transparent = opacity * base < 0.99
        if (material.transparent !== transparent) {
          material.transparent = transparent
          material.needsUpdate = true
        }
        material.opacity = opacity * base
      }
    },
    /** 다른 동작으로 부드럽게 넘어간다 */
    play(name: Clip) {
      const next = actions.get(name)
      if (!next || next === current) {
        return
      }
      next.reset().play()
      if (current) {
        next.crossFadeFrom(current, 0.25, false)
      }
      current = next
    },
  }
}

export type Character = Awaited<ReturnType<typeof loadCharacter>>
