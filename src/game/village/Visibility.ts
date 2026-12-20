import { Camera, Frustum, InstancedMesh, Matrix4, Object3D, Sphere } from 'three'
import { at } from './Guard'

// Only static GLB placements participate. Keep the full instance order for
// camera collision queries, the shadow pass and any non-rendering consumers.
export function createVisibility(roots: Iterable<Object3D>) {
  const batches: {
    mesh: InstancedMesh
    bounds: Sphere[]
    original: Float32Array
    visible: Float32Array
    indices: number[]
    count: number
  }[] = []
  const matrix = new Matrix4()
  for (const root of roots) {
    root.updateWorldMatrix(true, true)
    root.traverse((mesh) => {
      if (
        !(mesh instanceof InstancedMesh) ||
        !mesh.visible ||
        !mesh.frustumCulled ||
        mesh.count < 2 ||
        mesh.instanceColor ||
        mesh.morphTexture
      )
        return
      mesh.computeBoundingSphere()
      const bounds = Array.from({ length: mesh.count }, (_, i) => {
        mesh.getMatrixAt(i, matrix)
        const sphere = mesh.geometry
          .boundingSphere!.clone()
          .applyMatrix4(matrix.premultiply(mesh.matrixWorld))
        // Leave room for wind displacement at the edge of the screen.
        sphere.radius += 0.35
        return sphere
      })
      batches.push({
        mesh,
        bounds,
        original: mesh.instanceMatrix.array as Float32Array,
        visible: new Float32Array(16 * mesh.count),
        indices: [],
        count: mesh.count,
      })
    })
  }

  const frustum = new Frustum()
  const previous = new Matrix4()
  let active = false

  function restore() {
    if (!active) return
    for (const batch of batches) {
      const { mesh, bounds } = batch
      if (batch.count !== bounds.length) mesh.instanceMatrix.needsUpdate = true
      batch.count = bounds.length
      batch.indices.length = 0
    }
    active = false
  }

  function update(camera: Camera) {
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (active && previous.equals(matrix)) return
    previous.copy(matrix)
    active = true
    frustum.setFromProjectionMatrix(matrix)
    for (const batch of batches) {
      const { mesh, bounds, indices, visible } = batch
      let count = 0
      let changed = false
      for (let i = 0; i < bounds.length; i++) {
        if (!frustum.intersectsSphere(at(bounds, i))) continue
        if (indices[count] !== i) {
          indices[count] = i
          changed = true
          visible.set(mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16), count * 16)
        }
        count++
      }
      if (count !== batch.count || (changed && count < bounds.length))
        mesh.instanceMatrix.needsUpdate = true
      batch.count = count
    }
  }

  function draw(camera: Camera, render: () => void) {
    update(camera)
    for (const batch of batches) {
      const { mesh, count, bounds } = batch
      if (count === bounds.length) continue
      mesh.count = count
      if (!count) mesh.visible = false
      else mesh.instanceMatrix.array = batch.visible
    }
    try {
      render()
    } finally {
      for (const batch of batches) {
        const { mesh, count, bounds } = batch
        if (count === bounds.length) continue
        mesh.count = bounds.length
        if (!count) mesh.visible = true
        else mesh.instanceMatrix.array = batch.original
      }
    }
  }
  return { draw, restore }
}
