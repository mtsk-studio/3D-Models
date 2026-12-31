import * as T from 'three'
import { diameter, exposureArc } from './dynamics.js'

// Short virtual exposure. Project the wheel plane into screen space to sample
// along the spoke arc. The alpha mask separates the fixed caliper and upright.
// This changes appearance only. Mechanics integrate actual elapsed time.
export function shutterBuffers() {
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType })
  const spokes = target.clone()
  return {
    target,
    spokes,
    dispose() {
      target.dispose()
      spokes.dispose()
    },
  }
}
export function shutter(renderer, scene, camera, center, position, buffers) {
  const capturing = { value: false }
  const enabled = renderer.extensions.has('EXT_color_buffer_float')
  const { target, spokes } = buffers
  const pass = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    frame: { value: target.texture },
    front: { value: spokes.texture },
    separate: { value: false },
    plane: { value: new T.Matrix3() },
    unproject: { value: new T.Matrix3() },
    arc: { value: 0 },
    radius: { value: diameter(position) / 2 },
    lip: { value: position === 'rear' ? 0.288 : 0.275 },
    width: { value: position === 'rear' ? 0.173 : 0.139 },
    view: { value: new T.Matrix4() },
    inverseView: { value: new T.Matrix4() },
    eye: { value: new T.Vector3() },
    turn: { value: 0 },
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
    varying vec2 st;
    uniform float arc,lip,radius,width,turn;
    uniform mat4 view,inverseView;
    uniform vec3 eye;

    // Intersect the view ray with the tire cylinder. This avoids applying
    // a flat spoke homography to the rolling tread seen from the side.
    bool tread(out vec3 contact) {
      vec4 pt=inverseView*vec4(st*2.-1.,.8,1.);
      vec3 ray=normalize(pt.xyz/pt.w-eye);
      float a=dot(ray.xy,ray.xy),b=dot(eye.xy,ray.xy);
      float disc=b*b-a*(dot(eye.xy,eye.xy)-radius*radius);
      if(disc<=0.||a<.0001)return false;
      float t=(-b-sqrt(disc))/a;
      contact=eye+ray*t;
      return t>0.&&abs(contact.z)<width;
    }
    void main(){
      vec4 mid=texture2D(frame,st);
      if(mid.a<.01&&!separate)discard;
      vec3 color=mid.rgb;
      float opacity=step(.01,mid.a);
      if(mid.a>.75||separate){
        vec3 hit=unproject*vec3(st,1.);
        vec2 local=hit.xy/(abs(hit.z)<.000001?.000001:hit.z);
        float w=1.;
        bool face=separate && length(local)<lip;
        vec3 contact=vec3(0.);
        bool side=mid.a>.74&&!face&&tread(contact);
        if(side)local=contact.xy;
        if(mid.a<.01&&!face)discard;
        vec4 foreground=vec4(0.);
        float aperture=side?min(arc,1.22):arc*turn;
        aperture*=smoothstep(.002,.026,length(local));
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        float samples=aperture<.00001?1.:clamp(ceil(aperture*23.),10.,72.);
        float stepAngle=aperture/samples;
        float startAngle=stepAngle*jitter-aperture*.5;
        mat2 advance=mat2(cos(stepAngle),sin(stepAngle),-sin(stepAngle),cos(stepAngle));
        vec2 xy=mat2(cos(startAngle),sin(startAngle),-sin(startAngle),cos(startAngle))*local;
        for(int i=0;i<72;i++){
          if(float(i)>=samples)break;
          vec3 p=plane*vec3(xy,1.);
          vec2 tc=p.xy/p.z;
          if(side){
            vec4 px=view*vec4(xy,contact.z,1.);
            tc=(px.xy/px.w)*.5+.5;
          }
          xy=advance*xy;
          if(any(lessThan(tc,vec2(0.)))||any(greaterThan(tc,vec2(1.))))continue;
          vec4 tap=texture2D(frame,tc);
          if(face) foreground+=texture2D(front,tc);
          float weight=step(.74,tap.a)*step(.74,mid.a);
          color+=tap.rgb*weight;
          w+=weight;
        }
        color/=w;
        if(face){
          foreground/=samples;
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
    draw(rpm, brakeOnly, dt) {
      const oblique = Math.abs(camera.position.z - center.z) / camera.position.distanceTo(center)
      if (
        !enabled ||
        rpm < 45 ||
        (brakeOnly && oblique < 0.28) ||
        camera.position.distanceTo(center) < 0.55
      ) {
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
      uniforms.view.value
        .copy(camera.projectionMatrix)
        .multiply(camera.matrixWorldInverse)
        .multiply(offset.makeTranslation(center.x, center.y, center.z))
      uniforms.inverseView.value.copy(uniforms.view.value).invert()
      uniforms.eye.value.subVectors(camera.position, center)
      uniforms.arc.value = exposureArc(rpm, dt)
      uniforms.turn.value = T.MathUtils.smoothstep(oblique, 0.055, 0.41)
      renderer.getDrawingBufferSize(dims)
      target.setSize(dims.x, dims.y)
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
      quad.geometry.dispose()
      quad.material.dispose()
    },
  }
}
