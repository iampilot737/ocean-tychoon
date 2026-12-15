import { weatherAt } from './weather.js'
import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'

// Tileable fractal noise for the cloud field and small surface ripples.
function noise(normal) {
  const n = 512,
    h = new Float32Array(n * n),
    rgba = new Uint8Array(n * n * 4)
  for (let s = normal ? 8 : 4; s <= 256; s *= 2) {
    const field = Float32Array.from(
      { length: s * s },
      () => Math.random() - 0.5,
    )
    const sample = (x, y) => field[(x % s) + (y % s) * s]
    for (let i = 0; i < n * n; i++) {
      let x = ((i % n) * s) / n,
        y = ((i >> 9) * s) / n,
        X = Math.floor(x),
        Y = Math.floor(y)
      x -= X
      y -= Y
      x *= x * (3 - 2 * x)
      y *= y * (3 - 2 * y)
      h[i] +=
        ((1 - y) * ((1 - x) * sample(X, Y) + x * sample(X + 1, Y)) +
          y * ((1 - x) * sample(X, Y + 1) + x * sample(X + 1, Y + 1))) *
        Math.pow(4 / s, normal ? 1.18 : 0.83)
    }
  }
  const clamp = (x) => Math.max(0, Math.min(255, x))
  for (let i = 0; i < h.length; i++) {
    rgba.set(
      normal
        ? [
            clamp(128 + 3200 * (h[i] - h[i % 512 === 511 ? i - 511 : i + 1])),
            clamp(128 + 3200 * (h[i] - h[(i + n) % h.length])),
            245,
            255,
          ]
        : [clamp(128 + h[i] * 180), 0, 0, 255],
      4 * i,
    )
  }
  let tex = new T.DataTexture(rgba, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipMapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
export function environment(scene, mobile = false) {
  scene.fog = new T.FogExp2(0xb4e6fa, 0.009)
  const ambient = new T.HemisphereLight(0xfffaff, 0x95cdef, 1.85)
  scene.add(ambient)
  const climate = { value: new T.Vector4() },
    solar = { value: new T.Vector3() }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let sun = new T.DirectionalLight(0xffedca, 2.2)
  sun.position.set(8, 13, 4)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, {
    left: -7,
    right: 7,
    top: 7,
    bottom: -7,
    far: 35,
  })
  sun.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024)
  sun.shadow.normalBias = 0.025
  sun.shadow.intensity = 0.64
  scene.add(sun)
  const time = { value: 0 }
  let sky = new T.Mesh(
    new T.SphereGeometry(420, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { climate, solar, t: time, cloud: { value: noise(false) } },
      vertexShader: `varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec4 climate;uniform vec3 solar; varying vec3 v;uniform float t;uniform sampler2D cloud;
    void main(){
      vec3 d=normalize(v-cameraPosition);
      float y=max(.0,d.y);
      vec3 sky=mix(vec3(.78,.94,1.),vec3(.015,.49,.93),pow(smoothstep(0.,.52,y),.45));
      sky=mix(sky,vec3(.015,.26,.75),smoothstep(.45,1.,y));
      float day=climate.x, dusk=climate.y, storm=climate.z;
      float horizon=exp(-4.*y);
      sky=mix(mix(vec3(.015,.033,.105),vec3(.16,.27,.44),horizon),sky,day);
      float axis=dot(d,solar);
      float sun=max(axis,0.), moon=max(-axis,0.);
      sky=mix(sky,mix(vec3(.24,.14,.4),vec3(1.,.51,.25),horizon),dusk*.86);
      vec2 cell=d.xz/(1.+y)*180.;
      float seed=fract(sin(dot(floor(cell),vec2(12.9898,78.233)))*43758.545);
      float star=step(.985,seed)*(1.-smoothstep(.01,.19,length(fract(cell)-.5)));
      sky+=star*(1.-day)*smoothstep(.03,.25,y);
      sky+=vec3(1.,.8,.46)*(pow(sun,15.)*.32+pow(sun,550.)*.6+smoothstep(.9994,.9996,sun));
      sky+=vec3(.74,.87,1.)*(pow(moon,55.)*.22+smoothstep(.999,.9992,moon))*(1.-day);
      sky=mix(sky,vec3(.065,.13,.22)*(.48+.52*day),storm*.86);
      vec2 p=d.xz/(y+.07)*.146+vec2(t*.001,0.);
      float f=texture2D(cloud,p).r*.78+texture2D(cloud,p*3.6).r*.22;
      float c=smoothstep(.525-storm*.28,.65-storm*.16,f)*smoothstep(.007,.1,y);
      vec3 cloudColor=mix(vec3(.83,.94,.99),vec3(1.),smoothstep(.52,.70,f));
      cloudColor=mix(vec3(.08,.13,.24),cloudColor,day);
      cloudColor=mix(cloudColor,vec3(1.,.53,.38),dusk*.65);
      cloudColor=mix(cloudColor,vec3(.24,.34,.46)*(.35+.65*day)*(1.45-f),storm);
      sky=mix(sky,cloudColor,c);
      gl_FragColor=vec4(sky+climate.w*vec3(.2,.23,.29),1.);
    }`,
    }),
  )
  scene.add(sky)
  const geo = new T.PlaneGeometry(1, 1, mobile ? 86 : 142, mobile ? 86 : 142),
    pos = geo.attributes.position
  const spread = (x) => x * (52 + 2200 * x ** 4)
  for (let i = 0; i < pos.count; i++)
    pos.setXY(i, spread(pos.getX(i)), spread(pos.getY(i)))
  const sea = new Water(geo, {
    textureWidth: mobile ? 256 : 384,
    textureHeight: mobile ? 256 : 384,
    waterNormals: noise(true),
    distortionScale: 2.6,
    sunDirection: new T.Vector3(0.13, 0.44, -1).normalize(),
    sunColor: 0xffffff,
    waterColor: 0x00cfd3,
    fog: true,
  })
  sea.rotation.x = -Math.PI / 2
  sea.receiveShadow = true
  let m = sea.material
  m.uniforms.size.value = 10
  m.uniforms.climate = climate
  m.vertexShader = 'uniform vec4 climate;\n' + m.vertexShader
  m.uniforms.skyOnly = { value: false }
  m.fragmentShader =
    'uniform bool skyOnly; uniform vec4 climate;\n' + m.fragmentShader
  m.vertexShader = m.vertexShader
    .replace(
      'mirrorCoord = modelMatrix * vec4( position, 1.0 );',
      `
    vec3 p=position;
    p.z=.09*sin(p.x*1.3-p.y*.65+time*1.5)+.065*sin(p.y*1.7+time*1.9)+.035*sin(p.y*3.+p.x*2.-time*2.);
    p.z*=1.+.74*climate.z;
    mirrorCoord = modelMatrix * vec4(p,1.);`,
    )
    .replace('modelViewMatrix * vec4( position', 'modelViewMatrix * vec4( p')
  m.fragmentShader = m.fragmentShader
    .replace(
      'vec3 reflectionSample = vec3(',
      `
      vec3 horizon = mix(vec3(.045,.095,.21),vec3(.6,.86,1.),climate.x);
      horizon = mix(horizon,vec3(.83,.4,.24),climate.y);
      horizon *= 1. - .68*climate.z;
      float slope = clamp(reflect(-eyeDirection,surfaceNormal).y,0.,1.);
      vec3 reflectionSample = skyOnly ? horizon * (1.-.68*slope) : vec3(`,
    )
    .replace('1.5, 1.0, 1.5', '1.05, 1.0, 1.05')
    .replace(
      'vec3 outgoingLight = albedo;',
      `
    vec3 deep=mix(vec3(.001,.39,.52),vec3(.001,.092,.29),smoothstep(.0,26.,distance));
    vec3 tint=mix(vec3(.09,.11,.24),vec3(1.),climate.x);
    tint=mix(tint,vec3(.55,.36,.48),climate.y);
    tint*=1.-.63*climate.z;
    vec3 outgoingLight=tint*(deep*(.59+theta)+scatter*.24)*getShadowMask()+vec3(-.022,0.,.025)+reflectionSample*(.03+.22*pow(1.-theta,4.))+specularLight*2.;
  `,
    )
  scene.add(sea)
  // The water reflection renders the entire world a second time. Reuse the
  // previous image between updates while continuing to animate surface waves.
  const reflect = sea.onBeforeRender
  let nextReflection = -1,
    interval = 0,
    previousCamera = null
  sea.onBeforeRender = function (renderer, world, camera) {
    // Water normally updates eye only during a full reflection pass.
    m.uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld)
    if (m.uniforms.skyOnly.value) {
      previousCamera = null
      return
    }
    if (camera === previousCamera && time.value < nextReflection) return
    previousCamera = camera
    nextReflection = time.value + interval
    reflect.call(this, renderer, world, camera)
  }
  const rain = createRain(mobile, time, climate)
  scene.add(rain)
  return (t, quality = 'auto', scale = 1, seconds = 0, eye) => {
    const { angle, height, day, dusk, storm, flash } = weatherAt(seconds)
    const light = reduced.matches ? 0 : flash
    climate.value.set(day, dusk, storm, light)
    solar.value.set(Math.cos(angle), height * 0.8, height * 0.6)
    sun.position.copy(solar.value).multiplyScalar(height < 0 ? -16 : 16)
    sun.color.setRGB(
      0.48 + 0.52 * day,
      0.65 + 0.2 * day - 0.24 * dusk,
      1 - 0.4 * day - 0.27 * dusk,
    )
    sun.intensity = (0.65 + 1.55 * day) * (1 - 0.88 * storm) * (1 - 0.75 * dusk)
    ambient.color.setRGB(
      0.52 + 0.48 * day,
      0.7 + 0.26 * day - 0.22 * dusk,
      1 - 0.42 * dusk,
    )
    ambient.intensity = 0.8 + 1.05 * day - 0.36 * storm + 0.8 * light
    scene.fog.color
      .setRGB(
        0.025 + 0.44 * day + 0.4 * dusk,
        0.065 + 0.73 * day - 0.16 * dusk,
        0.16 + 0.8 * day - 0.34 * dusk,
      )
      .multiplyScalar(1 - 0.78 * storm)
    scene.fog.density = 0.009 + 0.018 * storm
    m.uniforms.sunDirection.value.copy(sun.position).normalize()
    m.uniforms.sunColor.value
      .copy(sun.color)
      .multiplyScalar(sun.intensity / 2.2)
    m.uniforms.distortionScale.value = 2.6 + 2 * storm
    rain.visible = storm > 0 && !!eye
    if (rain.visible) rain.position.copy(eye)

    m.uniforms.skyOnly.value =
      quality === 'performance' || (quality === 'auto' && scale < 1 && !mobile)
    interval =
      quality === 'high' ? 0 : scale < 1 ? 1 / 12 : mobile ? 1 / 18 : 1 / 30
    time.value = t
    m.uniforms.time.value = t
  }
}

// One GPU draw call for all drops. Wrap around the camera even on upper decks.
function createRain(mobile, t, climate) {
  const geometry = new T.BufferGeometry()
  const points = []
  for (let i = 0; i < (mobile ? 540 : 1300); i++) {
    const x = Math.random() * 20,
      y = Math.random() * 14,
      z = Math.random() * 20
    points.push(x, y, z, x, y, z)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const rain = new T.LineSegments(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t, climate },
      vertexShader: `
  uniform float t;
  void main(){
    vec3 p=mod(position+vec3(3.,-15.,1.)*t,vec3(20.,14.,20.))-vec3(10.,7.,10.);
    p+=vec3(.067,-.335,.022)*float(gl_VertexID%2);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`,
      fragmentShader: `
  uniform vec4 climate;
  void main(){gl_FragColor=vec4(.69,.85,1.,climate.z*.32);}
  `,
    }),
  )
  rain.frustumCulled = false
  return rain
}
