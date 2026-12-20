import * as THREE from 'three'
import { sculpt } from './Shore'

export const SIZE = 52
// The authored splines, water UVs and colliders stay in the 52-unit layout.
export const MAP_METRES = 84
export const metresPerUnit = MAP_METRES / SIZE
export const unit = 1 / metresPerUnit

export function createTerrain() {
  const terrain = new THREE.Group()
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, 312, 312)
  sculpt(geometry)
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true }))
  // Interpolate distance before colouring the lip to avoid a sawtooth edge.
  ground.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 bank; varying vec2 vBank;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vBank=bank;',
      )
    shader.fragmentShader =
      'varying vec2 vBank;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float lip=smoothstep(.015,.055,vBank.x);
        float stripe=.96+.04*cos(vMapUv.x*54.+vMapUv.y*36.);
        vec3 clay=mix(vec3(.57,.29,.14),vec3(.80,.49,.25),smoothstep(-.21,.04,vBank.x));
        diffuseColor.rgb=mix(clay*stripe*texture2D(map,vMapUv).rgb,diffuseColor.rgb,max(lip,vBank.y));`,
      )
  }
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  terrain.add(ground)
  return { terrain, ground }
}
