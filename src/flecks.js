// Drifting pollen and fireflies that wrap round the camera, from Skidrush.
import * as THREE from 'three';
import { rng } from './util.js';
const rnd = rng(21), v = (x, y, z) => new THREE.Vector3(x, y, z);
export const uH = { value: 800 };
const flecks = (n, B, size, vel, color, add, sway) => {
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = rnd() * B;
    a[i * 3 + 1] = rnd() * B * 0.6;
    a[i * 3 + 2] = rnd() * B;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  return new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uH,
        vel: { value: vel },
        B: { value: v(B, B * 0.6, B) },
        col: { value: new THREE.Vector4(...color) },
        sz: { value: size },
        sw: { value: sway },
      },
      vertexShader:
        'uniform float uT,uH,sz,sw;uniform vec3 vel,B;varying float a;void main(){vec3 o=position+vel*uT+vec3(sin(uT*.9+position.y*3.),sin(uT*.6+position.x)*.4,cos(uT*.7+position.x*2.))*sw;vec3 p=mod(o-cameraPosition,B)-B*.5+cameraPosition;vec4 q=viewMatrix*vec4(p,1.);a=smoothstep(B.x*.5,B.x*.2,-q.z)*smoothstep(.5,2.5,-q.z);if(sw>1.5)a*=.25+.75*pow(.5+.5*sin(uT*2.+position.x*9.),3.);gl_Position=projectionMatrix*q;gl_PointSize=sz*(.6+fract(position.x*7.)*.8)*uH/-q.z;}',
      fragmentShader: `varying float a;uniform vec4 col;uniform vec3 uAmb;void main(){float r=max(1.-length(gl_PointCoord-.5)*2.,0.);gl_FragColor=${add ? 'vec4(col.rgb*a*col.a*r*r,1.)' : 'vec4(col.rgb*min(1.,uAmb.g*2.2+.15),a*col.a*smoothstep(0.,.6,r))'};}`,
    }),
  );
};
const make = (...a) => { const m = flecks(...a); m.frustumCulled = false; m.renderOrder = 4; return m; };
export const pollen = make(240, 40, 0.045, v(0.25, 0.1, 0.1), [1.5, 0.95, 0.5, 0.5], true, 1);
export const fireflies = make(60, 40, 0.1, v(0, 0.05, 0), [1.6, 2.2, 0.5, 1.3], true, 2.2);
