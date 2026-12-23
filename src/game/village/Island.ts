import * as T from 'three'

import { coastGeometry } from './Coastline'

/*
 * 마을 둘레의 해안. 네모난 마을 땅에서 풀 언덕과 모래사장이 바다로 내려간다.
 * 바다는 마을 물과 같은 재질을 쓰므로 Village.ts 에서 함께 만든다.
 */
export function createIsland(ground: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    // 마을 땅과 같은 풀 무늬 (finishTerrain 이 만든 것이라 여기서 지우지 않는다)
    map: ground.material.map,
  })
  const island = new T.Mesh(coastGeometry(), material)
  island.name = 'Island coast'
  island.receiveShadow = true
  return {
    island,
    dispose() {
      island.geometry.dispose()
      material.dispose()
    },
  }
}
