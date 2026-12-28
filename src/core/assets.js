import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

function b64ToBuffer(b64) {
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

// Ucitava .glb: iz ugradjenog base64 (jedan HTML fajl) ili sa servera (models/)
export function loadModel(file) {
  const embedded = window.__MODELS__ && window.__MODELS__[file];
  return new Promise((resolve, reject) => {
    if (embedded) loader.parse(b64ToBuffer(embedded), '', (g) => resolve(g.scene), reject);
    else loader.load(import.meta.env.BASE_URL + 'models/' + file, (g) => resolve(g.scene), undefined, reject);
  });
}

// Uklanja kamere/svetla/prazne cvorove koje modeli donose iz Blendera
export function stripNonMesh(root) {
  const kill = [];
  root.traverse((o) => { if (o.isLight || o.isCamera) kill.push(o); });
  kill.forEach((o) => o.parent && o.parent.remove(o));
}

// Pretvara model u listu delova {geometry, material} u koordinatama "dna u (0,0,0)",
// skaliran na zadatu visinu. Takvi delovi se mogu instancirati (jedan draw call po delu).
export function bakeParts(root, targetHeight, { node = null, dropLowerThan = 0 } = {}) {
  const src = node || root;
  src.updateWorldMatrix(true, true);
  const meshes = [];
  src.traverse((o) => { if (o.isMesh) meshes.push(o); });
  // geometrije u zajednickom koordinatnom sistemu modela
  let items = meshes.map((m) => {
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    g.computeBoundingBox();
    return { g, material: m.material, h: g.boundingBox.max.y - g.boundingBox.min.y };
  });
  // izbaci niske delove (npr. travnati "humak" u podnozju nekih modela drveca)
  if (dropLowerThan) {
    const all = new THREE.Box3();
    items.forEach((i) => all.union(i.g.boundingBox));
    const H = all.max.y - all.min.y;
    items = items.filter((i) => i.h > dropLowerThan * H);
  }
  const box = new THREE.Box3();
  items.forEach((i) => box.union(i.g.boundingBox));
  const size = box.getSize(new THREE.Vector3());
  const k = targetHeight / size.y;
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const fix = new THREE.Matrix4()
    .makeScale(k, k, k)
    .multiply(new THREE.Matrix4().makeTranslation(-cx, -box.min.y, -cz));
  const parts = items.map((i) => ({ geometry: i.g.applyMatrix4(fix), material: i.material }));
  return { parts, width: Math.max(size.x, size.z) * k, height: targetHeight };
}

// Zajednicki materijali ne treba da koriste osvetljenje koje "bljestavi" - ujednacavamo
export function tuneMaterials(parts) {
  for (const p of parts) {
    const m = p.material;
    if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
    m.metalness = 0; m.roughness = 1;
  }
}
