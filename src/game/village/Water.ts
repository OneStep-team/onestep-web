import * as THREE from 'three'

// GLB material names are the contract for the four water assets.
export function hanWater(root: THREE.Object3D) {
  const time = { value: 0 }
  const maps: [THREE.Texture, number][] = []
  const seen = new Set<THREE.MeshStandardMaterial>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const m = o.material
    if (!(m instanceof THREE.MeshStandardMaterial) || !/^(Water_|Fall_|Jet_)/.test(m.name)) return
    const side = m.name.startsWith('Water_side')
    const stream = /^(Fall_|Jet_)/.test(m.name)
    o.castShadow = false
    o.receiveShadow = !side
    o.renderOrder = side ? 1 : stream ? 4 : 2
    if (seen.has(m)) return
    seen.add(m)
    m.depthWrite = false
    m.envMapIntensity = 1
    if (side || !m.map) return
    if (stream) {
      // Materials can be shared by several splash meshes. Scroll each map once.
      m.side = THREE.DoubleSide
      m.map = m.map.clone()
      m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping
      m.map.needsUpdate = true
      maps.push([m.map, m.name.startsWith('Jet_') ? 0.95 : 0.55])
      return
    }
    if (!m.normalMap) return
    m.onBeforeCompile = (s) => {
      // 수면: 무늬를 일렁이게, 잔물결은 두 겹으로 흘린다
      s.uniforms.hT = time
      s.vertexShader =
        'uniform float hT;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        transformed.y += .010*sin(position.x*3.1+hT*1.5)+.008*sin(position.z*4.3-hT*1.9+position.x*1.7);`,
        )
      s.fragmentShader =
        'uniform float hT;\n' +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `vec2 hW=vec2(sin(vMapUv.y*38.+hT*1.25)+sin(vMapUv.x*27.-hT*.9),sin(vMapUv.x*41.+hT*1.1)+sin(vMapUv.y*23.+hT*.8))*.0021;
        vec4 hC=texture2D(map,vMapUv+hW); diffuseColor*=hC;`,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
        vec3 hA=texture2D(normalMap,vNormalMapUv+vec2(.012,-.055)*hT).xyz*2.-1., hB=texture2D(normalMap,vNormalMapUv*1.7+vec2(-.035,-.02)*hT).xyz*2.-1.;
        vec3 mapN=normalize(vec3((hA.xy+hB.xy)*.5*normalScale,1.)); normal=normalize(tbn*mapN);`,
          )
    }
    m.customProgramCacheKey = () => 'han-water'
  })
  return {
    update(t: number) {
      time.value = t
      for (const [map, speed] of maps) map.offset.y = 1 - ((t * speed) % 1)
    },
  }
}
