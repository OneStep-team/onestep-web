import * as T from 'three'
import { createLoader, waterUrl } from './Assets'
import { waterLevel } from './Shore'
import { falls, rise, reach } from './Terraces'

// Decode only the water primitives. Each source tile also contains its own
// terrain, vegetation and cut faces that would overlap the village.
async function waterParts(name: 'waterfall' | 'river' | 'beach', accept: RegExp) {
  const url = waterUrl(name)
  const loader = await createLoader()
  loader.register((parser) => ({
    name: 'VillageWater',
    async beforeRoot() {
      const { nodes, meshes, materials, scenes } = parser.json
      scenes[0].nodes = nodes.flatMap((node: { mesh?: number }, i: number) => {
        if (node.mesh === undefined) return []
        const primitive = meshes[node.mesh].primitives[0]
        return accept.test(materials[primitive.material].name) ? [i] : []
      })
      if (!scenes[0].nodes.length) throw new Error('No matching water material')
    },
  }))
  try {
    return (await loader.loadAsync(url)).scene
  } catch (error) {
    console.warn('Using procedural water', url, error)
  }
}

export async function loadCascades() {
  const source = await waterParts('waterfall', /^Fall_/)
  if (!source) return
  const group = new T.Group()
  group.name = 'Village cascades'
  group.position.set(falls[0], 0, falls[1])
  group.rotation.y = T.MathUtils.degToRad(falls[2])
  // Reuse the two different lips twice. Anchor each at the bottom pool.
  for (const mesh of source.children) {
    if (!(mesh instanceof T.Mesh)) continue
    mesh.geometry.computeBoundingBox()
    const high = mesh.geometry.boundingBox.min.z < 0
    for (const level of high ? [1, 3] : [0, 2]) {
      const sheet = mesh.clone()
      const base = level === 0 ? waterLevel : level * rise
      sheet.scale.set(1.49, ((level + 1) * rise - base) / 1.3, 1.02)
      sheet.position.set(
        high ? -0.09 : -0.04,
        0.025 + base - (high ? 1.1 : -0.2) * sheet.scale.y,
        -level * reach - (high ? -1.6 : 1.25) * sheet.scale.z,
      )
      group.add(sheet)
    }
  }
  return group
}

export function loadRiver() {
  return waterParts('river', /^Water_river$/)
}

export function loadSea() {
  return waterParts('beach', /^Water_sea$/)
}
