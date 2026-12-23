import * as T from 'three'
import type { TimeOfDay, WeatherType } from '@/types/game'
import type { Model, Slot } from './Models'
import type { Finish } from './Surfaces'
import { SIZE, metresPerUnit } from './Terrain'
import { terraces } from './Terraces'

// Shared by the village and the standalone GLB viewer. Only the key casts shadows.
export function daylight(scene: T.Scene) {
  // 원본 그림처럼 늦은 오후의 따뜻한 햇빛 (동료 피드백 9: 전체 색감)
  const sun = new T.DirectionalLight(0xffe0b2, 2.85)
  sun.position.set(-27, 42, 20)
  const sky = new T.HemisphereLight(0xeef3ff, 0xffd8ae, 1.74)
  const rim = new T.DirectionalLight(0xffeccc, 0.44)
  rim.position.set(20, 14, -35)
  scene.add(sun, sky, rim)
  return { sun, sky, rim }
}

export function villageLight(scene: T.Scene, renderer: T.WebGLRenderer) {
  const { sun, sky, rim } = daylight(scene)
  sun.position.multiplyScalar(metresPerUnit)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -49,
    right: 49,
    top: 49,
    bottom: -49,
    near: 5,
    far: 126,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.027
  sun.shadow.bias = -0.00009
  sun.shadow.radius = 3.1
  sun.shadow.intensity = 0.78
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  return { sun, sky, rim, haze: new T.Fog(0xe6eef2, 16 * metresPerUnit, 78 * metresPerUnit) }
}

export interface VillageLights {
  sun: T.DirectionalLight
  sky: T.HemisphereLight
  rim: T.DirectionalLight
  haze: T.Fog
}

interface LightPreset {
  sunColor: number
  sunIntensity: number
  skyColor: number
  groundColor: number
  skyIntensity: number
  rimColor: number
  rimIntensity: number
  fogColor: number
  fogNear: number
  fogFar: number
}

const SUN_POSITIONS: Record<TimeOfDay, readonly [number, number, number]> = {
  DAY: [-27, 42, 20],
  SUNSET: [-42, 17, 14],
  NIGHT: [26, 38, -18],
}

const ATMOSPHERE_PRESETS: Record<TimeOfDay, Record<WeatherType, LightPreset>> = {
  DAY: {
    SUNNY: {
      sunColor: 0xffe0b2,
      sunIntensity: 2.85,
      skyColor: 0xeef3ff,
      groundColor: 0xffd8ae,
      skyIntensity: 1.74,
      rimColor: 0xffeccc,
      rimIntensity: 0.44,
      fogColor: 0xe6eef2,
      fogNear: 16,
      fogFar: 78,
    },
    CLOUDY: {
      sunColor: 0xdbe4ef,
      sunIntensity: 1.95,
      skyColor: 0xd0dce8,
      groundColor: 0xc8c2b8,
      skyIntensity: 1.65,
      rimColor: 0xdce4ee,
      rimIntensity: 0.35,
      fogColor: 0xd4dde5,
      fogNear: 14,
      fogFar: 64,
    },
    RAINY: {
      sunColor: 0xb9cde0,
      sunIntensity: 1.45,
      skyColor: 0x9fb3c8,
      groundColor: 0x8c9ca6,
      skyIntensity: 1.5,
      rimColor: 0xb8ccdf,
      rimIntensity: 0.3,
      fogColor: 0xb4c4d2,
      fogNear: 11,
      fogFar: 52,
    },
    SNOWY: {
      sunColor: 0xf2f7ff,
      sunIntensity: 2.3,
      skyColor: 0xe6f0fa,
      groundColor: 0xdce6f0,
      skyIntensity: 1.95,
      rimColor: 0xffffff,
      rimIntensity: 0.55,
      fogColor: 0xe4eef7,
      fogNear: 12,
      fogFar: 58,
    },
  },
  SUNSET: {
    SUNNY: {
      sunColor: 0xffa66b,
      sunIntensity: 2.6,
      skyColor: 0xd8a8c8,
      groundColor: 0xffb480,
      skyIntensity: 1.55,
      rimColor: 0xffc78a,
      rimIntensity: 0.62,
      fogColor: 0xf2ccb8,
      fogNear: 15,
      fogFar: 72,
    },
    CLOUDY: {
      sunColor: 0xd8a898,
      sunIntensity: 1.75,
      skyColor: 0xc8a4bc,
      groundColor: 0xd89f7e,
      skyIntensity: 1.4,
      rimColor: 0xffc78a,
      rimIntensity: 0.62,
      fogColor: 0xd2bec2,
      fogNear: 13,
      fogFar: 62,
    },
    RAINY: {
      sunColor: 0xb69ca8,
      sunIntensity: 1.35,
      skyColor: 0xa694ab,
      groundColor: 0x9b8682,
      skyIntensity: 1.25,
      rimColor: 0xffc78a,
      rimIntensity: 0.62,
      fogColor: 0xb4aebc,
      fogNear: 11,
      fogFar: 52,
    },
    SNOWY: {
      sunColor: 0xffe0c4,
      sunIntensity: 2.15,
      skyColor: 0xdec4d8,
      groundColor: 0xf2cfb8,
      skyIntensity: 1.65,
      rimColor: 0xffc78a,
      rimIntensity: 0.62,
      fogColor: 0xe8d5d2,
      fogNear: 12,
      fogFar: 58,
    },
  },
  NIGHT: {
    SUNNY: {
      sunColor: 0x9ec0ff,
      sunIntensity: 1.25,
      skyColor: 0x6b89c4,
      groundColor: 0x3c4b72,
      skyIntensity: 1.38,
      rimColor: 0xaecbff,
      rimIntensity: 0.55,
      fogColor: 0x2b3e66,
      fogNear: 13,
      fogFar: 62,
    },
    CLOUDY: {
      sunColor: 0x879ec0,
      sunIntensity: 0.92,
      skyColor: 0x5c75a6,
      groundColor: 0x384566,
      skyIntensity: 1.22,
      rimColor: 0xaecbff,
      rimIntensity: 0.55,
      fogColor: 0x283652,
      fogNear: 13,
      fogFar: 62,
    },
    RAINY: {
      sunColor: 0x788ea8,
      sunIntensity: 0.78,
      skyColor: 0x52698e,
      groundColor: 0x33405c,
      skyIntensity: 1.1,
      rimColor: 0xaecbff,
      rimIntensity: 0.55,
      fogColor: 0x243148,
      fogNear: 13,
      fogFar: 62,
    },
    SNOWY: {
      sunColor: 0xc6dcff,
      sunIntensity: 1.45,
      skyColor: 0x7e9cd2,
      groundColor: 0x4c5e88,
      skyIntensity: 1.55,
      rimColor: 0xaecbff,
      rimIntensity: 0.55,
      fogColor: 0x354970,
      fogNear: 13,
      fogFar: 62,
    },
  },
}

/** 현재 시각과 Open-Meteo is_day 를 조합해 낮·노을·밤을 고른다 */
export function resolveTimeOfDay(now = new Date(), isDay?: boolean | null): TimeOfDay {
  const hour = now.getHours() + now.getMinutes() / 60
  if (isDay === false) {
    return hour >= 16.5 && hour < 19.25 ? 'SUNSET' : 'NIGHT'
  }
  if (isDay === true) {
    return hour >= 16.5 && hour < 19.5 ? 'SUNSET' : 'DAY'
  }
  if (hour >= 6 && hour < 17) {
    return 'DAY'
  }
  if (hour >= 17 && hour < 19.5) {
    return 'SUNSET'
  }
  return 'NIGHT'
}

export interface CharacterAtmosphere {
  /** 3D 스프라이트(주인공·NPC·주민) 곱셈 색 (낮 맑음 = 0xffffff) */
  spriteColor: number
  /** 주인공 발밑 그림자 투명도 배율 */
  shadowScale: number
  /** 2D 1인칭 대화·웰컴 캐릭터 환경 광원 필터 (표정 가독성 유지) */
  stageFilter: string
}

const CHARACTER_ATMOSPHERE_PRESETS: Record<TimeOfDay, Record<WeatherType, CharacterAtmosphere>> = {
  DAY: {
    SUNNY: { spriteColor: 0xffffff, shadowScale: 1.0, stageFilter: 'none' },
    CLOUDY: {
      spriteColor: 0xe6edf4,
      shadowScale: 0.78,
      stageFilter: 'brightness(0.94) saturate(0.92)',
    },
    RAINY: {
      spriteColor: 0xcbd8e6,
      shadowScale: 0.65,
      stageFilter: 'brightness(0.88) saturate(0.86)',
    },
    SNOWY: {
      spriteColor: 0xf4f8ff,
      shadowScale: 0.82,
      stageFilter: 'brightness(0.98) saturate(0.95)',
    },
  },
  SUNSET: {
    SUNNY: {
      spriteColor: 0xffd2ae,
      shadowScale: 0.88,
      stageFilter: 'brightness(0.92) sepia(0.18) saturate(1.12) hue-rotate(-8deg)',
    },
    CLOUDY: {
      spriteColor: 0xdcb8b0,
      shadowScale: 0.72,
      stageFilter: 'brightness(0.88) sepia(0.14) saturate(0.96)',
    },
    RAINY: {
      spriteColor: 0xc2aebc,
      shadowScale: 0.6,
      stageFilter: 'brightness(0.84) sepia(0.10) saturate(0.88)',
    },
    SNOWY: {
      spriteColor: 0xf0d6cc,
      shadowScale: 0.78,
      stageFilter: 'brightness(0.94) sepia(0.12) saturate(1.02)',
    },
  },
  NIGHT: {
    SUNNY: {
      spriteColor: 0x8ea7d1,
      shadowScale: 0.55,
      stageFilter: 'brightness(0.76) contrast(1.04) saturate(0.84) hue-rotate(8deg)',
    },
    CLOUDY: {
      spriteColor: 0x7e94ba,
      shadowScale: 0.48,
      stageFilter: 'brightness(0.72) contrast(1.04) saturate(0.80) hue-rotate(8deg)',
    },
    RAINY: {
      spriteColor: 0x7286a6,
      shadowScale: 0.44,
      stageFilter: 'brightness(0.69) contrast(1.03) saturate(0.76) hue-rotate(8deg)',
    },
    SNOWY: {
      spriteColor: 0xa6bce0,
      shadowScale: 0.6,
      stageFilter: 'brightness(0.81) contrast(1.03) saturate(0.86) hue-rotate(6deg)',
    },
  },
}

/** 실시간 날씨와 시간대에 맞는 3D·2D 캐릭터 밝기·색조를 돌려준다 */
export function characterTint(weather: WeatherType, timeOfDay: TimeOfDay): CharacterAtmosphere {
  return CHARACTER_ATMOSPHERE_PRESETS[timeOfDay][weather]
}

/** 실시간 날씨와 시간대에 맞춰 태양/달 위치·조명·안개 색을 바꾼다 */
export function applyAtmosphere(
  lights: VillageLights,
  weather: WeatherType,
  timeOfDay: TimeOfDay,
) {
  const preset = ATMOSPHERE_PRESETS[timeOfDay][weather]
  const [sx, sy, sz] = SUN_POSITIONS[timeOfDay]
  lights.sun.position.set(sx * metresPerUnit, sy * metresPerUnit, sz * metresPerUnit)
  lights.sun.shadow.camera.updateProjectionMatrix()
  lights.sun.color.setHex(preset.sunColor)
  lights.sun.intensity = preset.sunIntensity
  lights.sky.color.setHex(preset.skyColor)
  lights.sky.groundColor.setHex(preset.groundColor)
  lights.sky.intensity = preset.skyIntensity
  lights.rim.color.setHex(preset.rimColor)
  lights.rim.intensity = preset.rimIntensity
  lights.haze.color.setHex(preset.fogColor)
  lights.haze.near = preset.fogNear * metresPerUnit
  lights.haze.far = preset.fogFar * metresPerUnit
}

/** 실시간 날씨에 맞춰 낮 기준 마을 조명과 안개 색·거리를 맞춘다 */
export function applyWeatherLight(lights: VillageLights, weather: WeatherType) {
  applyAtmosphere(lights, weather, 'DAY')
}

// Grade lit surfaces in linear light. Keep the overlay, collision mask and grid untouched.
export function softenColors(root: T.Object3D, sight?: { value: number }) {
  const seen = new Set<T.MeshStandardMaterial>()
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return
    const material = object.material
    if (!(material instanceof T.MeshStandardMaterial) || seen.has(material)) return
    seen.add(material)
    const compile = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-daylight' + (sight ? '-sight' : '')
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      if (sight) {
        shader.uniforms.uSight = sight
        // Open a soft, dithered window only in foreground fragments covering
        // the player. Depth and shadows elsewhere stay unchanged.
        shader.fragmentShader =
          'uniform float uSight;\n' +
          shader.fragmentShader.replace(
            '#include <clipping_planes_fragment>',
            `
          #include <clipping_planes_fragment>
          if (uSight > 0. && vViewPosition.z < uSight - .55) {
            vec2 p = vViewPosition.xy * uSight / max(.05, vViewPosition.z);
            p.y -= .34;
            float edge = length(p / vec2(.44, .64));
            float noise = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
            if (edge < .64 + noise * .16) discard;
          }
        `,
          )
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        vec3 lit=gl_FragColor.rgb;
        float luminance=dot(lit,vec3(.2126,.7152,.0722));
        lit=mix(lit,vec3(luminance),.04);
        lit*=vec3(1.05,1.01,.94);
        lit+=vec3(.022,.016,.012)*(1.-smoothstep(0.,.45,luminance));
        vec3 excess=max(lit-.75,vec3(0.));
        gl_FragColor.rgb=min(lit,vec3(.75))+excess/(1.+excess*4.);
        #include <tonemapping_fragment>
      `,
      )
    }
    material.needsUpdate = true
  })
}

// Soft contact darkening, painted once from the same transforms as the placed models.
// Width and depth are falloff radii in model metres.
const footprints: Partial<Record<Model, [number, number, number]>> = {
  beach_lounger: [0.61, 1.16, 0.5],
  sandbox: [1.82, 1.82, 0.65],
  seesaw: [1.28, 0.56, 0.44],
  cafe_set: [1.3, 0.84, 0.48],
  apple_tree: [1.3, 1.15, 0.65],
  orange_tree: [1.05, 0.95, 0.65],
  pine: [0.98, 0.91, 0.56],
  palm: [0.93, 0.82, 0.52],
  cottage: [3.55, 2.95, 0.91],
  bakery: [3.75, 2.88, 0.91],
  town_hall: [4.48, 3.1, 0.93],
  bench: [1.48, 0.73, 0.62],
  streetlamp: [0.49, 0.46, 0.66],
  fountain: [2.65, 2.65, 0.92],
  bus_stop: [2.23, 1.5, 0.64],
  fence: [1.43, 0.39, 0.52],
  swing: [2.34, 1.34, 0.24],
  slide: [0.92, 2.76, 0.45],
  rock_03: [1.5, 1.02, 0.73],
  rock_12: [0.87, 0.69, 0.65],
  foliage_06: [0.72, 0.69, 0.54],
  foliage_08: [0.72, 0.69, 0.54],
  foliage_12: [0.55, 0.5, 0.55],
}

export function contactMap(
  slots: Slot[],
  ground: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>,
  surfaces: Map<Finish, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>,
) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.translate(512, 512)
  ctx.scale(1024 / SIZE, 1024 / SIZE)
  function shade(x: number, z: number, w: number, d: number, opacity: number) {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(w, d)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, 'rgba(0,0,0,' + opacity + ')')
    g.addColorStop(0.52, 'rgba(0,0,0,' + opacity * 0.67 + ')')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  for (const { name, matrix } of slots) {
    const e = matrix.elements
    const shape = footprints[name] ?? [0.52, 0.39, 0.24]
    ctx.save()
    ctx.transform(e[0], e[2], e[8], e[10], e[12], e[14])
    shade(0, 0, ...shape)
    if (name === 'bench') for (const x of [-0.72, 0.72]) shade(x, 0, 0.31, 0.48, 0.46)
    if (name === 'swing')
      for (const x of [-1.55, 1.55]) for (const z of [-0.78, 0.78]) shade(x, z, 0.38, 0.32, 0.58)
    if (name.endsWith('_tree') || name === 'pine' || name === 'palm') shade(0, 0, 0.52, 0.47, 0.62)
    ctx.restore()
  }
  // Fade the foot of each bank, leaving the grass edge on the upper level bright.
  for (const { outline } of terraces) {
    ctx.save()
    ctx.beginPath()
    for (const [x, z] of outline) ctx.lineTo(x, z)
    ctx.closePath()
    ctx.rect(-SIZE / 2, -SIZE / 2, SIZE, SIZE)
    ctx.clip('evenodd')
    ctx.beginPath()
    for (const [x, z] of outline) ctx.lineTo(x, z)
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(0,0,0,.042)'
    for (let i = 1; i <= 12; i++) {
      ctx.lineWidth = i * 0.13
      ctx.stroke()
    }
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.channel = 1
  function apply(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) {
    const pos = mesh.geometry.getAttribute('position')
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = mesh === ground ? -pos.getY(i) : pos.getZ(i)
      // 마을 밖 바다에는 그늘이 없다. 가장자리 그늘이 길게 늘어지지 않도록 빈 자리를 쓴다
      const outside = Math.max(Math.abs(x), Math.abs(z)) > SIZE / 2 + 0.01
      uv[2 * i] = 0.5 + (outside ? -SIZE / 2 : x) / SIZE
      uv[2 * i + 1] = 0.5 + (outside ? -SIZE / 2 : z) / SIZE
    }
    mesh.geometry.setAttribute('uv1', new T.BufferAttribute(uv, 2))
    mesh.material.aoMap = map
  }
  apply(ground)
  surfaces.forEach((mesh, kind) => {
    if (kind !== 'cliff') apply(mesh)
  })
  return map
}

// A feathered footprint moves with the player without redrawing the village shadow map.
export function playerShade() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  for (const [offset, alpha] of [
    [0, 0.54],
    [0.36, 0.38],
    [0.72, 0.19],
    [1, 0],
  ] as const)
    g.addColorStop(offset, 'rgba(255,255,255,' + alpha + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 96, 96)
  const map = new T.CanvasTexture(canvas)
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1.38, 1.38),
    new T.MeshBasicMaterial({ color: 0x443a33, map, transparent: true, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.035
  return mesh
}
