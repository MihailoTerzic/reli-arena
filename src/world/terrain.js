import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CFG } from '../core/config.js';

const A = CFG.arena;

// Rampe: pozicija, pravac (0 = ka -Z), duzina, sirina, visina
const RAMPS = [
  { x: 0,   z: -38,  a: 0,            len: 20, wid: 10, h: 6.0 },
  { x: -46, z: -70,  a: 0.55,         len: 16, wid: 9,  h: 3.8 },
  { x: 52,  z: -26,  a: -Math.PI / 2, len: 14, wid: 8,  h: 3.0 },
  { x: -58, z: 28,   a: Math.PI / 2,  len: 15, wid: 9,  h: 3.4 },
  { x: 24,  z: 62,   a: Math.PI,      len: 24, wid: 11, h: 7.5 },
  { x: -10, z: 84,   a: -2.4,         len: 12, wid: 8,  h: 2.8 },
  { x: 92,  z: 78,   a: -2.0,         len: 15, wid: 9,  h: 3.6 },
  { x: -96, z: -40,  a: 0.25,         len: 21, wid: 10, h: 6.5 },
  { x: -118, z: 112, a: Math.PI / 2,  len: 14, wid: 9,  h: 3.4 },   // skakaonica na visoravni planine
  { x: 134, z: 8,    a: 0,            len: 15, wid: 9,  h: 3.6 },
  { x: -128, z: -108, a: 1.57,        len: 15, wid: 9,  h: 3.4 },
];
// Humke ("whoops") - niz malih uzvisenja
const BUMPS = [];
for (let i = 0; i < 7; i++) BUMPS.push({ x: 34, z: 6 + i * 7, r: 3.8, h: 0.5 });
for (let i = 0; i < 6; i++) BUMPS.push({ x: -30 + i * 7, z: -12, r: 3.8, h: 0.5 });

// Voda: reka kroz celu mapu (istok-zapad), jezero i blatne barice
export const WATER_Y = -0.3;
export const RIVER = {
  halfW: 3.5,
  z: (x) => 45 + 14 * Math.sin(0.035 * x + 3),
  slope: (x) => 14 * 0.035 * Math.cos(0.035 * x + 3),
};
export const LAKE = { x: 100, z: -98, R: 48 };       // veliko mocvarno jezero u jugoistocnom cosku
export const ISLAND = { x: 110, z: -90, R: 8 };         // ostrvo sa drvetom
// normalizovano rastojanje od centra jezera (oblik jezera je blago nepravilan; <R znaci unutar jezera)
export function lakeWarp(th) { return 1 + 0.12 * Math.sin(3 * th + 1) + 0.07 * Math.sin(5 * th + 2); }
export function lakeDist(x, z) {
  const dx = x - LAKE.x, dz = z - LAKE.z;
  return Math.hypot(dx, dz) / lakeWarp(Math.atan2(dz, dx));
}
// ravne podloge ispod zidova od sanduka (da se slazu stabilno)
export const WALLS = [
  { x: 4, z: -112, R: 10, y: -0.59, tan: 0 },
  { x: -112, z: -8, R: 10, y: 0.98, tan: Math.PI / 2 },
];
// planinica u severozapadnom coskli: blaga uzbrdica (do ~25°) do visoravni na vrhu
export const MOUNTAIN = { x: -110, z: 112, R: 72, plateau: 11, H: 20 };
export const MUD = [
  { x: 70, z: 12, R: 7 }, { x: -72, z: -8, R: 6 }, { x: 30, z: -55, R: 6 },
  { x: 105, z: 100, R: 7 }, { x: -100, z: -90, R: 6 },
];
const mix = (a, b, t) => a + (b - a) * t;
export function riverDist(x, z) {
  const s = RIVER.slope(x);
  return Math.abs(z - RIVER.z(x)) / Math.sqrt(1 + s * s);
}

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function rampHeight(r, x, z) {
  const dx = x - r.x, dz = z - r.z;
  const ux = Math.sin(r.a), uz = -Math.cos(r.a);
  const u = dx * ux + dz * uz;
  const v = -dx * uz + dz * ux;
  if (u < 0 || u > r.len) return 0;
  const side = smooth(r.wid / 2, r.wid / 2 - 1.6, Math.abs(v));
  return r.h * Math.pow(u / r.len, 1.25) * side;
}

export function rampMask(x, z) {
  let m = 0;
  for (const r of RAMPS) {
    const dx = x - r.x, dz = z - r.z;
    const ux = Math.sin(r.a), uz = -Math.cos(r.a);
    const u = dx * ux + dz * uz;
    const v = -dx * uz + dz * ux;
    if (u >= -0.5 && u <= r.len + 0.5 && Math.abs(v) <= r.wid / 2 + 0.3) m = 1;
  }
  return m;
}

export function heightAt(x, z) {
  // blagi brezuljci, mirni oko pocetne tacke
  const calm = smooth(10, 35, Math.hypot(x, z));
  let h = calm * (1.3 * Math.sin(x * 0.045) * Math.cos(z * 0.04) + 0.6 * Math.sin(x * 0.11 + z * 0.07));
  {
    const dm = Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z);
    if (dm < MOUNTAIN.R) {
      const lin = (MOUNTAIN.R - Math.max(dm, MOUNTAIN.plateau)) / (MOUNTAIN.R - MOUNTAIN.plateau);
      const k = 0.45 * lin + 0.55 * smooth(MOUNTAIN.R, MOUNTAIN.plateau, dm);     // pravilnija padina (do ~26°), mogu da se penju kola
      h += MOUNTAIN.H * k + 1.2 * k * (1 - k) * 2 * Math.sin(x * 0.12 + z * 0.05) * Math.cos(z * 0.11);
    }
  }
  for (const r of RAMPS) h += rampHeight(r, x, z);
  for (const b of BUMPS) {
    const d = Math.hypot(x - b.x, z - b.z) / b.r;
    if (d < 1) h += b.h * (0.5 + 0.5 * Math.cos(Math.PI * d));
  }
  // reka: ravni nasipi (0.35 m) i korito (-0.85 m)
  const dr = riverDist(x, z);
  if (dr < RIVER.halfW + 8) {
    h = mix(h, 0.35, smooth(RIVER.halfW + 8, RIVER.halfW + 2.5, dr));
    h = mix(h, -0.85, smooth(RIVER.halfW + 3.2, RIVER.halfW - 1.5, dr));
  }
  // jezero: duboka udubina (-1.0 m) okruzena ravnom obalom
  const dl = lakeDist(x, z);
  if (dl < LAKE.R + 9) {
    h = mix(h, 0.35, smooth(LAKE.R + 9, LAKE.R + 2.5, dl));
    h = mix(h, -1.6, smooth(LAKE.R, LAKE.R * 0.4, dl));
    const di = Math.hypot(x - ISLAND.x, z - ISLAND.z);
    if (di < ISLAND.R + 4) h = mix(h, 0.3, smooth(ISLAND.R + 4, ISLAND.R - 0.5, di));
  }
  for (const w of WALLS) {
    const dw = Math.hypot(x - w.x, z - w.z);
    if (dw < w.R + 6) h = mix(h, w.y, smooth(w.R + 6, w.R, dw));
  }
  // blatne barice: plitke udubine
  for (const m of MUD) {
    const dm = Math.hypot(x - m.x, z - m.z);
    if (dm < m.R + 5) {
      h = mix(h, 0.05, smooth(m.R + 5, m.R + 1, dm));
      h = mix(h, -0.12, smooth(m.R + 0.5, m.R - 1.5, dm));
    }
  }

  // ivica arene: blago brdo do nevidljivog zida (A-14), iza zida brdo naglo raste
  return h + edgeH(x, z);
}

// visina ivice arene (brdo); korito reke je ukopano u odnosu na nju, pa reka "silazi" niz brdo
export function edgeH(x, z) {
  const e = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - (A - 30));
  return 0.1 * Math.pow(e, 1.35) + 0.03 * Math.pow(Math.max(0, e - 16), 2.4);
}

// 'water' (dubina u m) ili 'mud' ili null - za usporavanje auta i zabranu postavljanja objekata
export function waterDepthAt(x, z) {
  const inRiver = riverDist(x, z) < RIVER.halfW + 1.5;
  const inLake = lakeDist(x, z) < LAKE.R + 1;
  if (!inRiver && !inLake) return 0;
  return Math.max(0, WATER_Y - heightAt(x, z));
}
export function inMud(x, z) {
  return MUD.some((m) => Math.hypot(x - m.x, z - m.z) < m.R);
}
// zona u kojoj se ne postavljaju kutije/drvece (voda + obale + blato)
export function inWaterZone(x, z, margin = 0) {
  return Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z) < MOUNTAIN.R + margin
    || riverDist(x, z) < RIVER.halfW + 7 + margin
    || lakeDist(x, z) < LAKE.R + 8 + margin
    || MUD.some((m) => Math.hypot(x - m.x, z - m.z) < m.R + 3 + margin);
}

export function createTerrain(scene, world, groundMaterial) {
  const E = CFG.cell;
  const N = Math.round((2 * A) / E);          // broj celija po strani
  const V = N + 1;

  // ---- vizuelni mesh (flat shading, boja po temenu) ----
  const pos = new Float32Array(V * V * 3);
  const col = new Float32Array(V * V * 3);
  const c = new THREE.Color();
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const x = -A + i * E, z = A - j * E;
      const h = heightAt(x, z);
      const k = (j * V + i) * 3;
      pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
      const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
      const rnd = n - Math.floor(n);
      const mm = Math.max(Math.abs(x), Math.abs(z));
      const wetR = riverDist(x, z), wetL = lakeDist(x, z);
      let mud = false;
      for (const m of MUD) if (Math.hypot(x - m.x, z - m.z) < m.R + 0.8) mud = true;
      if (h < WATER_Y + edgeH(x, z) - 0.05 && (wetR < RIVER.halfW + 3 || wetL < LAKE.R + 3)) (wetL < LAKE.R + 3 ? c.setRGB(0.10 + rnd * 0.03, 0.17 + rnd * 0.03, 0.11) : c.setRGB(0.26 + rnd * 0.03, 0.27, 0.27)); // dno
      else if (mud) c.setRGB(0.20 + rnd * 0.03, 0.18 + rnd * 0.02, 0.09);                       // blato (moćvara)
      else if (wetL < LAKE.R + 12) { const k = smooth(LAKE.R + 12, LAKE.R + 3, wetL); c.setRGB(0.80 + (0.20 - 0.80) * k + rnd * 0.04, 0.56 + (0.30 - 0.56) * k + rnd * 0.04, 0.34 + (0.14 - 0.34) * k); }   // zelenkasto-maslinasto tlo oko mocvare
      else if (wetR < RIVER.halfW + 4.5) c.setRGB(0.58 + rnd * 0.04, 0.41 + rnd * 0.03, 0.27); // vlazan pesak
      else if (rampMask(x, z)) c.setRGB(0.60 + rnd * 0.05, 0.32 + rnd * 0.04, 0.19);          // crvena glina
      else if (h > 7 || mm > A - 17) c.setRGB(0.46 + rnd * 0.05, 0.29 + rnd * 0.03, 0.22); // crvenkasta stena / ivica
      else c.setRGB(0.80 + rnd * 0.05 - h * 0.012, 0.56 + rnd * 0.05 - h * 0.012, 0.34 + rnd * 0.04 - h * 0.008); // narandzasti pesak
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
    }
  }
  const idx = new Uint32Array(N * N * 6);
  let t = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * V + i, b = a + 1, d = a + V, e = d + 1;
      idx[t++] = a; idx[t++] = b; idx[t++] = d;
      idx[t++] = b; idx[t++] = e; idx[t++] = d;
    }
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo = geo.toNonIndexed();               // za flat shading (boja po temenu ostaje)
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  scene.add(mesh);

  let flowW = null, flowE = null;
  // ---- voda (samo vizuelna providna povrs; teren iznad nivoa vode je sakriva) ----
  const waterMat = new THREE.MeshPhongMaterial({
    color: 0x4aa3c0, emissive: 0x123c52, specular: 0xffb070, shininess: 90, transparent: true, opacity: 0.84, depthWrite: false });
  {
    const half = RIVER.halfW + 3.2;
    // tekstura sa svetlim prugama koja klizi niz reku
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
    const cx = cv.getContext('2d'); cx.fillStyle = '#f2ffff'; cx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 40; i++) {
      cx.fillStyle = `rgba(255,255,255,${0.5 + Math.random() * 0.5})`;
      cx.fillRect(Math.random() * 60, Math.random() * 128, 1 + Math.random() * 3, 6 + Math.random() * 16);
    }
    // reka tece sa OBE strane: sa zapadnog i istocnog brda ka sredini mape (voda se penje uz brdo = izvor)
    const makeRibbon = (x0, x1) => {
      const pts = [], uvs = [], idx2 = [];
      let vAcc = 0;
      for (let x = x0; x <= x1 + 1e-6; x += 1.5) {
        const zc = RIVER.z(x), k = half * Math.sqrt(1 + RIVER.slope(x) ** 2);
        const y = WATER_Y + edgeH(x, zc);
        pts.push(x, y, zc - k, x, y, zc + k);
        uvs.push(0, vAcc, 1, vAcc); vAcc += 1.5 / 8;
      }
      for (let i = 0; i < pts.length / 6 - 1; i++) { const a = i * 2; idx2.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx2); g.computeVertexNormals();
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const mat = waterMat.clone(); mat.map = tex;
      const m = new THREE.Mesh(g, mat); m.renderOrder = 1; scene.add(m);
      return tex;
    };
    flowW = makeRibbon(-A + 1, 0);        // zapad -> sredina (tece ka +x)
    flowE = makeRibbon(0, A - 1);         // istok -> sredina (tece ka -x)
    // jezero: nepravilan oblik, tamnozelena mocvarna voda
    const lakeMat = new THREE.MeshPhongMaterial({
      color: 0x2c6a3a, emissive: 0x0b2a14, specular: 0xffb070, shininess: 60, transparent: true, opacity: 0.9, depthWrite: false });
    const lp = [LAKE.x, WATER_Y, LAKE.z], li = [];
    const N = 96;
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * Math.PI * 2, r = (LAKE.R + 3.5) * lakeWarp(th);
      lp.push(LAKE.x + Math.cos(th) * r, WATER_Y, LAKE.z + Math.sin(th) * r);
      if (i < N) li.push(0, i + 2, i + 1);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lg.setIndex(li); lg.computeVertexNormals();
    const lake = new THREE.Mesh(lg, lakeMat);
    lake.renderOrder = 1;
    scene.add(lake);
  }

  // ---- mocvare: mutna plitka voda + trska ----
  const swampMat = new THREE.MeshPhongMaterial({
    color: 0x4a4a24, specular: 0xffa860, shininess: 40, transparent: true, opacity: 0.78, depthWrite: false });
  const reedGeo = new THREE.ConeGeometry(0.07, 1.3, 4); reedGeo.translate(0, 0.65, 0);
  const reedMat = new THREE.MeshLambertMaterial({ color: 0x6b6a2a });
  const reedPos = [];
  for (const m of MUD) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(m.R + 0.4, 32), swampMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(m.x, -0.06, m.z);
    disc.renderOrder = 1;
    scene.add(disc);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + Math.sin(i * 12.9) * 0.3, r = m.R + 0.3 + (Math.sin(i * 7.7) * 0.5 + 0.5) * 2.2;
      const rx = m.x + Math.cos(a) * r, rz = m.z + Math.sin(a) * r;
      reedPos.push([rx, heightAt(rx, rz), rz, 0.8 + (Math.sin(i * 3.3) * 0.5 + 0.5) * 0.9]);
    }
  }
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedPos.length);
  const dm = new THREE.Matrix4();
  reedPos.forEach(([x, y, z, s], i) => { dm.makeScale(1, s, 1).setPosition(x, y, z); reeds.setMatrixAt(i, dm); });
  scene.add(reeds);

  // ---- fizicki heightfield ----
  // Heightfield lezi u lokalnoj X-Y ravni (visina = lokalno Z). Rotacijom -90° oko X:
  // lokalno (x, y, h) -> svet (x, h, -y).  data[i][j]: i duz X, j duz -Z.
  const data = [];
  for (let i = 0; i < V; i++) {
    const row = new Array(V);
    for (let j = 0; j < V; j++) row[j] = heightAt(-A + i * E, A - j * E);
    data.push(row);
  }
  const shape = new CANNON.Heightfield(data, { elementSize: E });
  const body = new CANNON.Body({ mass: 0, material: groundMaterial });
  body.addShape(shape);
  body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  body.position.set(-A, 0, A);
  world.addBody(body);

  // nevidljivi zidovi oko arene (rezerva ako se auto popne na ivicu brda)
  const wallH = 40, wt = 1;
  for (const [x, z, hx, hz] of [[0, -(A - 15), A, wt], [0, A - 15, A, wt], [-(A - 15), 0, wt, A], [A - 15, 0, wt, A]]) {
    const wall = new CANNON.Body({ mass: 0, material: groundMaterial });
    wall.addShape(new CANNON.Box(new CANNON.Vec3(hx, wallH, hz)));
    wall.position.set(x, wallH - 10, z);
    world.addBody(wall);
  }

  // animacija toka vode (poziva se iz glavne petlje)
  const update = (dt) => { flowW.offset.y -= dt * 0.55; flowE.offset.y += dt * 0.55; };
  return { mesh, body, update };
}

export { RAMPS };
