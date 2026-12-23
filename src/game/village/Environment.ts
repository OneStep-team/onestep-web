import { waterLevel } from './Shore'
import { hanWater } from './Water'
import * as T from 'three'
import { disposeMesh, type Model } from './Models'
import { at } from './Guard'
import { coast, falls, reach, rise, world } from './Terraces'

// Material patches run on the GPU. Imported geometry and the collision map stay fixed.
type Time = { value: number }
type Effect = {
  vertex?: string
  fragment?: string
  declarations?: string
  fragmentHeader?: string
  attributes?: string
  sampleMap?: boolean
}

function attach(material: T.MeshStandardMaterial, time: Time, key: string, fx: Effect) {
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSeconds = time
    const header = 'uniform float uSeconds;\n' + (fx.declarations ?? '') + '\n'
    shader.vertexShader =
      header +
      (fx.attributes ?? '') +
      '\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' + (fx.vertex ?? ''),
      )
    shader.fragmentShader =
      header +
      (fx.fragmentHeader ?? '') +
      '\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n' + (fx.fragment ?? ''),
      )
    if (fx.sampleMap)
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '')
  }
  material.needsUpdate = true
}

// Project onto the same coast segments as the sea collider. The signed
// distance drives shoaling, foam and wave phase across the curved beach.
const shoreline = coast
  .slice(1)
  .map(([x, z], i) => {
    const [a, b] = at(coast, i)
    return `shoreSegment(p,vec2(${a.toFixed(2)},${b.toFixed(2)}),vec2(${x.toFixed(2)},${z.toFixed(2)}),d);`
  })
  .join('\n')

const water: Effect = {
  sampleMap: true,
  attributes: 'attribute vec3 current; attribute vec2 channel;',
  declarations: `varying vec3 vCurrent; varying vec3 vPoint; varying vec2 vChannel;
    uniform bool hasRiver;
    uniform sampler2D riverColor;
    uniform sampler2D riverNormal;
    uniform bool hasSea;
    uniform sampler2D seaColor;
    uniform sampler2D seaNormal;`,
  fragmentHeader: `
    // Short, broken sun reflections. Fade subpixel crests in distant views.
    float glitter(vec2 p,float t){
      float wobble=sin(p.x*3.8+p.y*5.1+t*1.2)+.45*sin(p.x*9.7-p.y*4.6-t*2.);
      float phase=p.y*30.+p.x*2.4+wobble*2.1-t*3.3;
      float patches=sin(p.x*11.+p.y*8.2+t*1.6)+sin(p.x*4.2-p.y*13.-t*2.3)+.5*wobble;
      float footprint=fwidth(phase);
      float line=smoothstep(.82-min(.45,footprint*.18),1.,cos(phase));
      return line*smoothstep(1.14,1.99,patches)/(1.+footprint*.75);
    }
    void shoreSegment(vec2 p,vec2 a,vec2 b,inout float d){
      vec2 ab=b-a;
      vec2 v=p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.);
      float dist=length(v);
      if(dist<abs(d))d=dot(v,vec2(ab.y,-ab.x))<0.?-dist:dist;
    }
    // 마을 안 바다는 원래 해안선에서, 섬 둘레 바다는 미리 재어 둔 물가 거리로 깊이를 정한다.
    float shoreDistance(vec2 p){
      float d=100.;
      ${shoreline}
      return d;
    }
    vec3 ocean(vec2 p,float t,float d){
      float along=dot(p,vec2(.82,-.57));
      float tide=.16*sin(along*1.23+t*1.6)+.07*sin(along*2.8-t*1.9);
      float u=1.-abs(mod(along*.12,2.)-1.);
      float wave=d+tide+.13*sin(d*3.7+t*2.);
      float v=clamp(.31+wave*.21+.085*cos(u*4.7),.03,.99);
      vec3 paint=texture2D(seaColor,vec2(u,v)).rgb;
      vec2 uv=p*.18;
      vec2 n=texture2D(seaNormal,fract(uv+vec2(-.012,-.055)*t)).rg
            +texture2D(seaNormal,fract(uv*1.7+vec2(.035,-.02)*t)).rg-1.;
      vec3 blue=mix(vec3(.18,.66,.63),vec3(.055,.30,.55),smoothstep(0.,6.,d));
      float breaker=1.-smoothstep(1.5,3.55,d);
      vec3 water=mix(blue,paint,breaker*.82);
      water=mix(water,vec3(.92,.76,.48),smoothstep(.28,.72,-wave));
      float crest=sin(4.*d+t*2.4+n.x*3.+sin(along*2.+t));
      return water*(1.+dot(n,vec2(.12,.18)))+.055*smoothstep(.83,1.,crest);
    }`,
  vertex: `
    vChannel=channel;
    vCurrent=current;
    vPoint=position;
    if(current.z>3.5){
      transformed.y+=.045*sin(5.*position.x+3.*position.z+uSeconds*6.);
      transformed.z+=.047*cos(7.*position.x+uSeconds*4.);
    }else if(current.z>2.5){
      float tide=sin(position.x*.85+position.z*.47-uSeconds*1.65);
      transformed.xz+=current.xy*(.13*tide+.04*sin(position.x*4.+uSeconds*2.));
    }
  `,
  fragment: `
    if(hasCascade && (vCurrent.z>3.5 || (vCurrent.z>1.5 && vCurrent.z<2.5)))discard;
    vec2 p=vPoint.xz;
    float t=uSeconds;
    if(hasSea && vCurrent.z>2.5 && vCurrent.z<3.5)discard;
    if(vCurrent.z>2.5){
      diffuseColor.rgb*=.94+.06*cos(p.x*3.7-t*2.);
    }else if(vCurrent.z>1.5){
      // A continuous sheet with fast, broken streaks and a bright lip.
      float across=dot(p,vec2(vCurrent.y,-vCurrent.x));
      float band=sin(across*28.+.42*sin(across*17.+t*3.));
      float drop=vPoint.y*10.+t*14.+sin(across*23.)*3.;
      float streak=smoothstep(.35,1.,band)*(.38+.62*smoothstep(-.8,.6,sin(drop)));
      float height=fract((vPoint.y+.015)/${rise.toFixed(2)});
      float edge=pow(abs(height*2.-1.),5.);
      diffuseColor.rgb=mix(vec3(.20,.56,.84),vec3(.92,1.,1.),.17+.58*streak+.25*edge);
    }else{
      // Two overlapping advection phases avoid stretched ripples around bends.
      float sea=step(.5,vCurrent.z);
      float sunlit=glitter(p,t)+.48*glitter(p*1.64+5.,-t*.85);
      sunlit*=.74+.26*sin(p.x*1.6+p.y*.8+t*.57);
      float phase=fract(t*.32);
      vec2 flow=vCurrent.xy*.29;
      vec2 uv=vMapUv+vec2(.008*sin(p.y*5.+t*2.),.006*sin(p.x*7.-t*2.));
      vec3 a=texture2D(map,uv-flow*phase).rgb;
      vec3 b=texture2D(map,uv-flow*fract(phase+.5)).rgb;
      vec3 ripple=mix(a,b,abs(2.*phase-1.));
      diffuseColor.rgb*=ripple;
      if(hasRiver && sea<.5){
        // Mirror the painted reach at its ends to avoid a hard texture seam.
        float along=vChannel.y;
        float v=1.-abs(mod(along/8.,2.)-1.);
        float bank=vChannel.x-.5;
        float u=.45+.41*bank+.055*sin(4.9*v-2.)+.014*sin(along*3.-t);
        float run=smoothstep(.15,1.,vPoint.y);
        v+=run*.028*sin(9.*v+bank*6.-t*2.3);
        vec3 paint=texture2D(riverColor,vec2(u,v+.005*sin(p.x*6.+t))).rgb;
        vec2 st=vec2(bank,along*.21);
        vec2 aN=texture2D(riverNormal,fract(st+vec2(t*.012,-t*.07))).rg;
        vec2 bN=texture2D(riverNormal,fract(st*1.73-vec2(t*.035,t*.028))).rg;
        float light=dot(aN+bN-1.,vec2(.16,.28));
        vec3 pool=mix(vec3(.065,.36,.51),vec3(.34,.71,.68),smoothstep(.24,.5,abs(bank)));
        diffuseColor.rgb=mix(pool,paint,.52)*(.84+.22*ripple+light);
        diffuseColor.rgb+=.13*smoothstep(.46,.50,abs(bank));
        float shore=-p.y-8.9-.31*sin(p.x*1.1)-max(0.,p.x+12.)*.62;
        float shallows=(1.-smoothstep(.1,.5,vPoint.y))*smoothstep(-.23,1.28,shore+.05*sin(p.x*6.+t));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.61,.33),shallows*.94);
        sunlit*=1.-shallows;
        // Use one world-space sample where the two ribbons meet under the falls.
        float fork=1.-smoothstep(1.55,2.75,length(p-vec2(-5.65,-9.65)));
        vec3 eddy=texture2D(riverColor,vec2(.45,.47)+(p+vec2(5.65,9.65))*.064+.01*sin(p.yx*5.+t)).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.09,.36,.51),eddy,.52)*ripple,fork);
      }
      if(hasSea && sea>.5)diffuseColor.rgb=ocean(p,t,vCurrent.z>1.15?vChannel.x:shoreDistance(p));
      // 넓은 바다에서는 잔무늬가 반복되어 보이므로 반짝임과 물결을 약하게 한다
      float calm=vCurrent.z>1.15?mix(1.,.16,smoothstep(1.,7.,vChannel.x)):1.;
      totalEmissiveRadiance+=vec3(1.45,1.52,1.48)*sunlit*(.82+.36*sea)*calm;
      float drift=sin(p.x*1.7+p.y*2.6+t*.43)+sin(p.y*3.4-t*.72);
      float crest=sin(p.x*2.2+p.y*14.-t*2.8+1.7*drift);
      float flicker=sin(p.x*6.1-p.y*3.+t*1.5+drift*2.)+sin(p.y*2.+p.x*4.3-t);
      float glint=smoothstep(.90,1.,crest)*smoothstep(.74,1.7,flicker);
      float wave=sin(p.x*2.8+p.y*4.1-t*1.3+.65*drift);
      diffuseColor.rgb+=vec3(.03,.043,.05)*wave*calm+vec3(.55,.59,.61)*glint*(.78+sea*.22)*calm;
    }
  `,
}

function wind(name: Model): Effect {
  const tree = name.endsWith('_tree') || name === 'pine' || name === 'palm'
  const small = name.startsWith('flowers') || name === 'foliage_17'
  const strength = tree ? 0.036 : small ? 0.17 : 0.075
  return {
    vertex: `
    vec2 origin=instanceMatrix[3].xz;
    float phase=dot(origin,vec2(.61,.42));
    float gust=sin(uSeconds*1.83-phase)+.33*sin(uSeconds*3.16+phase*.63);
    float h=max(0.,position.y-${tree ? 1.05 : 0.025});
    float bend=h*${strength}*gust;
    transformed.x+=bend;
    transformed.z+=bend*.42+h*.009*sin(uSeconds*3.9+phase+position.x*3.);
    transformed.y-=bend*bend*.19;
  `,
  }
}

const swing: Effect = {
  vertex: `
  float side=step(0.,position.x);
  float angle=mix(.12,.085,side)*sin(uSeconds*2.37+side*1.75);
  vec2 arm=position.yz-vec2(2.23,0.);
  transformed.yz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*arm+vec2(2.23,0.);
`,
}

// A single draw call for ballistic spray at all four landings.
function spray(time: Time) {
  const count = 4 * 32
  const material = new T.MeshBasicMaterial({ color: 0xf2fcff })
  material.onBeforeCompile = (s) => {
    s.uniforms.uSeconds = time
    s.vertexShader =
      'uniform float uSeconds; attribute vec4 flight;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        float age=fract(uSeconds/flight.y+flight.x);
        vec3 transformed=position*flight.w*sin(age*3.14159);
        transformed.y+=4.9*flight.y*flight.y*age*(1.-age);
        transformed.xz+=vec2(-.35,.64)*age*flight.z;
      `,
      )
  }
  const geo = new T.IcosahedronGeometry(1, 0)
  const flight = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
  geo.setAttribute('flight', flight)
  const mesh = new T.InstancedMesh(geo, material, count)
  mesh.name = 'Waterfall spray'
  for (let i = 0; i < count; i++) {
    const level = Math.floor(i / 32)
    const [x, z] = world(falls, ((i % 32) / 31 - 0.5) * 2.97, -level * reach + 0.62)
    const r = 0.019 + (0.022 * ((i * 17) % 23)) / 23
    mesh.setMatrixAt(
      i,
      new T.Matrix4().makeTranslation(x, (level === 0 ? waterLevel : level * rise) + 0.18, z),
    )
    flight.setXYZW(
      i,
      (i * 0.618) % 1,
      0.46 + (0.23 * ((i * 11) % 19)) / 19,
      0.36 + (0.48 * ((i * 13) % 17)) / 17,
      r,
    )
  }
  return mesh
}

export function createEnvironment(
  scene: T.Object3D,
  river: T.MeshStandardMaterial,
  draw: () => void,
) {
  const time = { value: 0 }
  // Replace only the static water sampling, retaining shadows, fog and color management.
  attach(river, time, 'water', water)
  const mist = spray(time)
  scene.add(mist)
  let cascade: T.Group | undefined
  let falling: ReturnType<typeof hanWater> | undefined
  const imported = { value: false }
  const hasRiver = { value: false }
  const riverColor = { value: null as T.Texture | null }
  const riverNormal = { value: null as T.Texture | null }
  const waterGroups = new Set<T.Group>()
  const hasSea = { value: false }
  const seaColor = { value: null as T.Texture | null }
  const seaNormal = { value: null as T.Texture | null }
  const compile = river.onBeforeCompile
  river.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    Object.assign(shader.uniforms, {
      hasCascade: imported,
      hasRiver,
      riverColor,
      riverNormal,
      hasSea,
      seaColor,
      seaNormal,
    })
    shader.fragmentShader = 'uniform bool hasCascade;\n' + shader.fragmentShader
  }
  const fountains: ReturnType<typeof hanWater>[] = []
  let showModels = true
  function setModels(enabled: boolean) {
    showModels = enabled
    hasSea.value = enabled && !!seaColor.value && !!seaNormal.value
    hasRiver.value = enabled && !!riverColor.value && !!riverNormal.value
    imported.value = enabled && !!cascade
    if (cascade) cascade.visible = enabled
  }

  // Cache each version once, sharing the camera, scene, clock and water shader.
  function prepareWater(cascades?: T.Group, stream?: T.Group, sea?: T.Group) {
    for (const group of [cascades, stream, sea]) if (group) waterGroups.add(group)
    const animation = cascades ? hanWater(cascades) : undefined
    const waves = sea?.children[0],
      channel = stream?.children[0]
    const ocean = waves instanceof T.Mesh ? waves.material : null
    const flow = channel instanceof T.Mesh ? channel.material : null
    return {
      complete: !!(cascades && ocean?.map && ocean.normalMap && flow?.map && flow.normalMap),
      activate() {
        if (cascade) scene.remove(cascade)
        cascade = cascades
        falling = animation
        if (cascade) scene.add(cascade)
        falling?.update(time.value)
        seaColor.value = ocean?.map ?? null
        seaNormal.value = ocean?.normalMap ?? null
        riverColor.value = flow?.map ?? null
        riverNormal.value = flow?.normalMap ?? null
        setModels(showModels)
      },
    }
  }

  function bind(models: Map<Model, T.Object3D>) {
    const model = models.get('fountain')
    if (model) {
      // 물받이 수면을 원본 그림처럼 맑은 하늘색으로 (동료 피드백 1)
      model.traverse((o) => {
        if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
        if (o.material.name.startsWith('Water_') && !o.material.name.startsWith('Water_side'))
          o.material.color.set(0x8fd3f2)
      })
      const animation = hanWater(model)
      animation.update(time.value)
      fountains.push(animation)
    }
    models.forEach((root, name) =>
      root.traverse((o) => {
        if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
        if (name === 'swing' && o.name.startsWith('Seat')) {
          o.geometry.computeBoundingBox()
          if (o.geometry.boundingBox!.min.y < 2.2) attach(o.material, time, 'swing', swing)
        } else if (
          o instanceof T.InstancedMesh &&
          /(_tree$|^pine$|^palm$|^flowers_|^foliage_)/.test(name)
        ) {
          attach(o.material, time, 'wind-' + name, wind(name))
        }
      }),
    )
  }

  let enabled = false,
    frame = 0,
    last = 0
  function tick(now: number) {
    if (now - last >= 32) {
      time.value += Math.min(0.1, (now - last) / 1000)
      last = now
      falling?.update(time.value)
      for (const animation of fountains) animation.update(time.value)
      draw()
    }
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    last = performance.now()
    if (enabled && !document.hidden) frame = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', sync)
  return {
    bind,
    prepareWater,
    setModels,
    setEnabled(value: boolean) {
      enabled = value
      sync()
    },
    dispose() {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', sync)
      for (const group of waterGroups) {
        scene.remove(group)
        disposeMesh(group)
      }
      scene.remove(mist)
      mist.dispose()
      mist.geometry.dispose()
      mist.material.dispose()
    },
  }
}
