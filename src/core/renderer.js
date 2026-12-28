// Renderer, scena, kamera, nebo, sunce i svetla ("pustinjsko predvecerje")
import * as THREE from 'three';
import { CFG } from './config.js';

export const SUN_DIR = new THREE.Vector3(70, 36, -90).normalize();     // nisko sunce (~18° nad horizontom)

// nebo: kupola sa vertikalnim gradijentom (indigo -> ruzicasta -> narandzasta na horizontu)
function createSky() {
  const g = new THREE.SphereGeometry(380, 32, 16);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const stops = [
    [-1.0, 0xb9764a], [0.0, 0xf5a867], [0.12, 0xe58a62], [0.35, 0xb8607a], [1.0, 0x2f3470],
  ].map(([t, c]) => [t, new THREE.Color(c)]);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 380;
    let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k], [t1, c1] = stops[k + 1];
    tmp.copy(c0).lerp(c1, Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
    col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  mesh.renderOrder = -2;
  return mesh;
}

function createSunDisc() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CircleGeometry(15, 32), new THREE.MeshBasicMaterial({ color: 0xffe2b0, fog: false, depthWrite: false }));
  const glow = new THREE.Mesh(new THREE.CircleGeometry(48, 32), new THREE.MeshBasicMaterial({
    color: 0xff9a4a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, fog: false, depthWrite: false }));
  glow.position.z = -0.1; core.renderOrder = glow.renderOrder = -1;
  group.add(glow, core);
  return group;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, CFG.pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = CFG.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0a36a);
  scene.fog = new THREE.Fog(0xe39a66, 90, 330);

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 420);

  const sky = createSky();
  const sunDisc = createSunDisc();
  scene.add(sky, sunDisc);

  scene.add(new THREE.HemisphereLight(0xffb98a, 0x7a4a3a, 1.15));
  const sun = new THREE.DirectionalLight(0xff9d52, 2.3);
  sun.position.copy(SUN_DIR).multiplyScalar(120);
  sun.castShadow = CFG.shadows;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 20; sc.far = 260;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  // nebo i sunce prate kameru, senka prati auto
  function followCamera(carPos) {
    sun.position.copy(carPos).addScaledVector(SUN_DIR, 120);
    sun.target.position.copy(carPos);
    sky.position.copy(camera.position);
    sunDisc.position.copy(camera.position).addScaledVector(SUN_DIR, 340);
    sunDisc.lookAt(camera.position);
  }
  return { renderer, scene, camera, sun, followCamera };
}
