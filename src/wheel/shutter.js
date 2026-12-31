import * as T from 'three'

// Short virtual exposure. Project the wheel plane into screen space to sample
// along the spoke arc. The alpha mask separates the fixed caliper and upright.
// This changes appearance only. Mechanics integrate actual elapsed time.
export function shutter(renderer, scene, camera, center, position) {
  const capturing = { value: false }
  const enabled = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType })
  const spokes = target.clone()
  const pass = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    frame: { value: target.texture },
    front: { value: spokes.texture },
    separate: { value: false },
    plane: { value: new T.Matrix3() },
    unproject: { value: new T.Matrix3() },
    arc: { value: 0 },
  }
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader: `varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
    uniform sampler2D frame,front;\n    uniform bool separate;
    uniform mat3 plane,unproject;
    uniform float arc;
    varying vec2 st;
    void main(){
      vec4 mid=texture2D(frame,st);
      if(mid.a<.01&&!separate)discard;
      vec3 color=mid.rgb;
      float opacity=step(.01,mid.a);
      if(mid.a>.75||separate){
        vec3 hit=unproject*vec3(st,1.);
        vec2 local=hit.xy/hit.z;
        float w=1.;
        bool face=separate && length(local)<.278;
        if(mid.a<.01&&!face)discard;
        vec4 foreground=vec4(0.);
        float aperture=arc*smoothstep(.012,.08,length(local));
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        for(int i=0;i<44;i++){
          float a=aperture*((float(i)+jitter)/44.-.5);
          vec3 p=plane*vec3(mat2(cos(a),sin(a),-sin(a),cos(a))*local,1.);
          vec2 tc=p.xy/p.z;
          vec4 tap=texture2D(frame,tc);
          if(face) foreground+=texture2D(front,tc);
          float weight=step(.74,tap.a)*step(.74,mid.a);
          color+=tap.rgb*weight;
          w+=weight;
        }
        color/=w;
        if(face){
          foreground/=44.;
          opacity+=foreground.a*(1.-opacity);
          color=(foreground.rgb+color*(1.-foreground.a))/max(opacity,.001);
        }
      }
      gl_FragColor=vec4(color,opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  quad.frustumCulled = false
  pass.add(quad)
  const dims = new T.Vector2(),
    projection = new T.Matrix4(),
    offset = new T.Matrix4()
  function project(z) {
    const m = projection
      .copy(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse)
      .multiply(offset.makeTranslation(center.x, center.y, center.z + z)).elements
    // Homography from a point on the hub face to normalized screen coordinates.
    const h = uniforms.plane.value.set(
      (m[0] + m[3]) * 0.5,
      (m[4] + m[7]) * 0.5,
      (m[12] + m[15]) * 0.5,
      (m[1] + m[3]) * 0.5,
      (m[5] + m[7]) * 0.5,
      (m[13] + m[15]) * 0.5,
      m[3],
      m[7],
      m[15],
    )
    uniforms.unproject.value.copy(h).invert()
  }
  return {
    fixed(material) {
      if (!enabled) return
      material.onBeforeCompile = (shader) => {
        shader.uniforms.exposing = capturing
        shader.fragmentShader =
          'uniform bool exposing;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            '#include <opaque_fragment>\nif(exposing)gl_FragColor.a=.48;',
          )
      }
      material.customProgramCacheKey = () => 'wheel-fixed'
    },
    draw(rpm, brakeOnly) {
      const oblique = Math.abs(camera.position.z - center.z) / camera.position.distanceTo(center)
      if (!enabled || rpm < 65 || oblique < 0.28 || camera.position.distanceTo(center) < 0.55) {
        renderer.render(scene, camera)
        return
      }
      camera.updateMatrixWorld()
      const z =
        position === 'rear'
          ? brakeOnly
            ? 0.0315
            : camera.position.z > 0
              ? 0.157
              : -0.14
          : brakeOnly
            ? 0.016
            : camera.position.z > 0
              ? 0.112
              : -0.1
      project(z)
      uniforms.arc.value = ((rpm * 2 * Math.PI) / 60 / 740) * T.MathUtils.smoothstep(oblique, 0.28, 0.6)
      renderer.getDrawingBufferSize(dims)
      const scale = Math.min(1, 1200 / Math.max(dims.x, dims.y))
      target.setSize(Math.round(dims.x * scale), Math.round(dims.y * scale))
      capturing.value = true
      const separate = !brakeOnly && oblique > 0.6 && camera.position.z > center.z
      uniforms.separate.value = separate
      if (separate) {
        // Accumulate moving spoke coverage over an unobstructed view of the
        // brake. A fixed component must never sweep around with the wheel.
        spokes.setSize(target.width, target.height)
        camera.layers.set(1)
        renderer.setRenderTarget(spokes)
        renderer.render(scene, camera)
        camera.layers.set(0)
      }
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      camera.layers.enable(1)
      capturing.value = false
      renderer.render(pass, ortho)
    },
    dispose() {
      target.dispose()
      spokes.dispose()
      quad.geometry.dispose()
      quad.material.dispose()
    },
  }
}
