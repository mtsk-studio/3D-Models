import * as T from 'three'
export function studio(renderer) {
  const w = 512,
    h = 256,
    arr = new Float32Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const u = ((i % w) / w - 0.5) * Math.PI * 2,
      v = (Math.floor(i / w) / h - 0.5) * Math.PI
    const x = Math.cos(u) * Math.cos(v),
      y = Math.sin(v),
      z = Math.sin(u) * Math.cos(v)
    let a = 0.115 + 0.13 * (y * 0.5 + 0.5)
    if (y > 0.48 && y < 0.82) a += 2.9
    if (z > 0.4 && Math.abs(x + 0.58) < 0.16) a += 3.2
    if (z > 0.35 && y < -0.36 && y > -0.65) a += 2.25
    if (z < -0.55 && Math.abs(y) < 0.29) a += 1.2
    if (x > 0.68 && x < 0.81) a += 1.45
    const strip = y - 0.26 * x + 0.16
    if (z > 0.45 && Math.abs(strip) < 0.085) a += 1.65 * (1 - Math.abs(strip) / 0.085)
    if (z > 0.45 && Math.abs(strip - 0.16) < 0.018) a += 2.3
    arr.set([a * (1 - 0.09 * y), a * 0.99, a * (1.035 + 0.13 * y), 1], 4 * i)
  }
  const t = new T.DataTexture(arr, w, h, T.RGBAFormat, T.FloatType)
  t.mapping = T.EquirectangularReflectionMapping
  t.needsUpdate = true
  const pm = new T.PMREMGenerator(renderer),
    env = pm.fromEquirectangular(t)
  t.dispose()
  pm.dispose()
  return env
}
export function effects(sword) {
  const { voidM, steel, line, silver } = sword
  voidM.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      'gl_FragColor=vec4(0.001,0.00045,0.00025,1.);',
    )
  }
  const U = {
    time: { value: 0 },
    heat: { value: 0 },
    wake: { value: 1 },
    lens: { value: 0 },
    wave: { value: 0 },
    contact: { value: new T.Vector3() },
    aspect: { value: 1 },
    core: { value: new T.Vector3() },
    tex: { value: null },
    shadow: { value: 1 },
  }
  // Transform the blade only. The guard and handle share some base materials.
  const blades = new Map()
  sword.blade.traverse((mesh) => {
    if (!mesh.isMesh) return
    const src = mesh.material
    if (!blades.has(src)) blades.set(src, src === line ? src : src.clone())
    mesh.material = blades.get(src)
  })
  for (const [src, m] of blades) {
    const face = src === steel,
      edge = src === silver
    const tint = face
      ? 'vec3(1.,.529,.073)'
      : edge
        ? 'vec3(1.,.735,.29)'
        : src === line
          ? 'vec3(.56,.226,.036)'
          : 'vec3(.62,.253,.025)'
    m.customProgramCacheKey = () => 'aurum_' + src.name
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U)
      s.vertexShader =
        'varying vec3 forgeP;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nforgeP=position;')
      s.fragmentShader =
        'varying vec3 forgeP;uniform float time,heat;uniform vec3 contact;\n' +
        s.fragmentShader
          .replace(
            '#include <metalnessmap_fragment>',
            `
          #include <metalnessmap_fragment>
          float front=heat*1.24-(forgeP.x-58.)/1047.;
          float gild=smoothstep(.0,.175,front);
          vec3 alloy=${tint};
          float scratches=texture2D(map,vMapUv).g;
          diffuseColor.rgb=mix(diffuseColor.rgb,alloy*(.78+.36*scratches),gild);
          metalnessFactor=mix(metalnessFactor,.994,gild);
          roughnessFactor=mix(roughnessFactor,${edge ? '.125' : face ? '.218' : '.30'}*(.63+.49*texture2D(roughnessMap,vRoughnessMapUv).g),gild);
        `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
          vec3 baseNormal=normal;
          #include <normal_fragment_maps>
          normal=normalize(mix(normal,baseNormal,gild*.43));
        `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
          // Broad studio reflections across the cambered surface. Reflected
          // direction changes with the orbit. Narrow glints stay on the bevels.
          vec3 R=reflect(-normalize(vViewPosition),normal);
          float u=forgeP.x*.001, v=forgeP.y*.006;
          float a=R.x*.78+R.y*.62+u*1.10+v*.53+.036*sin(time*.87);
          float strip=pow(abs(cos(a*4.4+.27)),12.);
          float rimLight=exp(-abs(a-.57)*29.);
          float bounce=.072+.51*pow(abs(sin(a*4.4+1.35)),3.);
          vec3 reflected=alloy*(bounce+strip*1.1+rimLight*.74);
          vec3 finish=outgoingLight*${face ? '.46' : '.55'}+reflected*${face ? '.78' : edge ? '1.32' : '.45'};
          finish=finish/(1.+.36*max(0.,finish.r-1.));
          finish+=vec3(1.,.88,.56)*pow(strip,5.)*.21;
          finish*=.84+.27*scratches;
          outgoingLight=mix(outgoingLight,finish,gild);
          outgoingLight+=vec3(2.5,1.4,.35)*exp(-abs(front-.09)*57.)*smoothstep(0.,.05,heat);
          vec2 reach=(forgeP.xy-contact.xy)/vec2(67.,33.);
          float localFalloff=exp(-dot(reach,reach));
          outgoingLight+=contact.z*vec3(1.,.49,.055)*localFalloff*(.52+.29*scratches);
          #include <opaque_fragment>`,
          )
    }
  }
  const mat = new T.ShaderMaterial({
    uniforms: U,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 v;
 uniform float time,wake,heat,lens,wave,aspect,shadow;
 uniform vec3 core;uniform sampler2D tex;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 void main(){
   vec2 scale=vec2(aspect,1.);
   vec2 d=(v-core.xy)*scale/max(.0001,core.z);
   float r=length(d),a=atan(d.y,d.x);
   float curl=sin(a*8.+time*2.)*.4+sin(a*19.-time)*.23+sin(a*49.+time*3.)*.16+sin(a*94.-time*5.)*.16;
   float field=exp(-pow(abs(r-1.55)*1.32,2.))*smoothstep(1.,1.3,r);
   vec2 uv=v-(d/scale)*core.z*lens*field*(.078+.026*sin(time*3.+r*6.+a*2.));
   vec4 obj=texture2D(tex,uv);
   vec2 p=(uv-.5)*vec2(min(aspect,1.6),1.);
   vec3 bg=mix(vec3(.135,.151,.196),vec3(.008,.009,.016),smoothstep(.04,1.06,length(p)));
   bg*=1.-.68*lens-.09*(1.-wake)-.159*heat;
   bg+=vec3(.032,.019,.009)*exp(-dot(p-vec2(-.28,.19),p-vec2(-.28,.19))*8.)*(1.-lens);
   bg*=1.-.7*shadow*exp(-pow(abs(v.x-.47)*5.6,2.)-pow(abs(v.y-.10)*60.,2.));
   vec3 c=obj.rgb+(1.-obj.a)*bg;
   float rim=abs(r-1.);
   float fire=exp(-rim*44.)*3.2+exp(-rim*10.)*.55+exp(-rim*3.5)*.17;
   fire*=.96+curl*.33;
   fire+=smoothstep(.96,1.02,r)*exp(-abs(r-1.-.087*curl)*22.)*.54;
   float burst=exp(-abs(r-wave*12.)*7.)*(1.-wave)*step(.001,wave);
   vec3 flame=vec3(1.,.35,.034);
   float frontMetal=step(.007,max(obj.r,max(obj.g,obj.b)))*obj.a;fire*=smoothstep(.75,.993,r);fire*=1.-.84*frontMetal;c+=flame*wake*fire*(1.+lens*.53+heat*1.1);
   c+=vec3(1.,.85,.48)*(1.-frontMetal)*wake*exp(-rim*78.)*3.2;
   c+=flame*(burst*.86+heat*(.22*exp(-r*.38)+smoothstep(0.,.94,heat)*1.9*exp(-r*r*.91)*(1.-frontMetal)));
   c+=vec3(.003*(hash(gl_FragCoord.xy)-.5));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`,
  })
  const pass = new T.Scene()
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), mat))
  const sparks = new T.BufferGeometry(),
    points = []
  for (let i = 0; i < 420; i++) points.push(Math.random() * 6.283, Math.random(), Math.random())
  sparks.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const dust = new T.Points(
    sparks,
    new T.ShaderMaterial({
      uniforms: U,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `uniform float time,lens,heat;varying float alpha;
 void main(){
 float f=fract(position.y+time*(.05+.08*position.z)),a=position.x+time*(.52+position.y);
 float r=60.+f*f*(320.-heat*90.);
 vec3 p=vec3(cos(a)*r,sin(a)*r*.72,cos(a*4.+position.z*9.)*r*.33);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 alpha=lens*(1.-.83*heat)*sin(f*3.1416)*(.5+position.z);
 gl_PointSize=clamp((2.+position.z*7.)*2./gl_Position.w,1.,18.);}`,
      fragmentShader: `varying float alpha;void main(){float l=length(gl_PointCoord-.5);
 gl_FragColor=vec4(2.,.92,.25,alpha*exp(-l*10.));}`,
    }),
  )
  dust.frustumCulled = false
  return { U, pass, dust }
}
