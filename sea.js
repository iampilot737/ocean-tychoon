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
  scene.add(new T.HemisphereLight(0xfffaff, 0x95cdef, 1.85))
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
      uniforms: { t: time, cloud: { value: noise(false) } },
      vertexShader: `varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;uniform float t;uniform sampler2D cloud;
    void main(){
      vec3 d=normalize(v-cameraPosition);
      float y=max(.0,d.y);
      vec3 sky=mix(vec3(.78,.94,1.),vec3(.015,.49,.93),pow(smoothstep(0.,.52,y),.45));
      sky=mix(sky,vec3(.015,.26,.75),smoothstep(.45,1.,y));
      vec2 p=d.xz/(y+.07)*.146+vec2(t*.001,0.);
      float f=texture2D(cloud,p).r*.78+texture2D(cloud,p*3.6).r*.22;
      float c=smoothstep(.525,.65,f)*smoothstep(.007,.1,y);
      sky=mix(sky,mix(vec3(.83,.94,.99),vec3(1.),smoothstep(.52,.70,f)),c);
      float s=max(dot(d,normalize(vec3(.13,.44,-1.))),0.);
      gl_FragColor=vec4(sky+pow(s,15.)*.19+pow(s,550.)*.5+smoothstep(.9994,.9996,s),1.);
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
  m.vertexShader = m.vertexShader
    .replace(
      'mirrorCoord = modelMatrix * vec4( position, 1.0 );',
      `
    vec3 p=position;
    p.z=.09*sin(p.x*1.3-p.y*.65+time*1.5)+.065*sin(p.y*1.7+time*1.9)+.035*sin(p.y*3.+p.x*2.-time*2.);
    mirrorCoord = modelMatrix * vec4(p,1.);`,
    )
    .replace('modelViewMatrix * vec4( position', 'modelViewMatrix * vec4( p')
  m.fragmentShader = m.fragmentShader
    .replace('1.5, 1.0, 1.5', '1.05, 1.0, 1.05')
    .replace(
      'vec3 outgoingLight = albedo;',
      `
    vec3 deep=mix(vec3(.001,.39,.52),vec3(.001,.092,.29),smoothstep(.0,26.,distance));
    vec3 outgoingLight=(deep*(.59+theta)+scatter*.24)*getShadowMask()+vec3(-.022,0.,.025)+reflectionSample*(.03+.22*pow(1.-theta,4.))+specularLight*2.;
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
    if (camera === previousCamera && time.value < nextReflection) return
    previousCamera = camera
    nextReflection = time.value + interval
    reflect.call(this, renderer, world, camera)
  }
  return (t, quality = 'auto', scale = 1) => {
    interval =
      quality === 'high'
        ? 0
        : quality === 'performance' || scale < 1
          ? 1 / 12
          : mobile
            ? 1 / 18
            : 1 / 30
    time.value = t
    m.uniforms.time.value = t
  }
}
