import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { heightAt, RAMPS, inWaterZone, LAKE, ISLAND, lakeWarp } from './terrain.js';
import { bakeParts, tuneMaterials } from '../core/assets.js';
import { CFG } from '../core/config.js';

// deterministicki "random" da raspored bude isti pri svakom pokretanju
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function partsToGroup(parts, cast = true) {
  const g = new THREE.Group();
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.castShadow = cast; m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// ---------------- DINAMICKI OBJEKTI (kutije, burad, čunjevi, kamenčići) ----------------
export class Props {
  constructor(scene, world, assets, materials) {
    this.scene = scene; this.world = world; this.assets = assets; this.mats = materials;
    this.items = [];   // { body, mesh, home: {pos, quat} }
    this.rand = rng(7);
    this._build();
  }

  _add(body, mesh, offsetY = 0) {
    this.world.addBody(body);
    this.scene.add(mesh);
    this.items.push({
      body, mesh, offsetY,
      home: { p: body.position.clone(), q: body.quaternion.clone() },
    });
  }

  _crate(x, y, z, rotY = 0) {
    const size = 1.1;
    const mesh = partsToGroup(this.assets.crate.parts);
    const body = new CANNON.Body({ mass: 12, material: this.mats.prop });
    body.kind = 'crate';
    body.addShape(new CANNON.Box(new CANNON.Vec3(size / 2, size / 2, size / 2)));
    body.position.set(x, y + size / 2, z);
    body.quaternion.setFromEuler(0, rotY, 0);
    body.linearDamping = 0.05; body.angularDamping = 0.1;
    body.allowSleep = true; body.sleepSpeedLimit = 0.3; body.sleepTimeLimit = 1;
    const holder = new THREE.Group();
    mesh.position.y = -size / 2;
    holder.add(mesh);
    this._add(body, holder);
  }

  _barrel(x, y, z, color) {
    const r = 0.36, h = 0.95;
    const mat = new THREE.MeshLambertMaterial({ color });
    const g = new THREE.CylinderGeometry(r, r, h, 10);
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.01, r + 0.01, 0.1, 10),
      new THREE.MeshLambertMaterial({ color: 0xdddddd }));
    ring.position.y = 0.2; mesh.add(ring);
    const body = new CANNON.Body({ mass: 9, material: this.mats.prop });
    body.kind = 'barrel';
    body.addShape(new CANNON.Cylinder(r, r, h, 10));
    body.position.set(x, y + h / 2, z);
    body.linearDamping = 0.05; body.angularDamping = 0.1;
    body.allowSleep = true; body.sleepSpeedLimit = 0.3; body.sleepTimeLimit = 1;
    this._add(body, mesh);
  }

  _cone(x, y, z) {
    const h = 0.9;
    const holder = new THREE.Group();
    const m = partsToGroup(this.assets.cone.parts);
    m.position.y = -h / 2;
    holder.add(m);
    const body = new CANNON.Body({ mass: 2, material: this.mats.prop });
    body.kind = 'cone';
    body.addShape(new CANNON.Cylinder(0.1, 0.24, h, 8));
    body.position.set(x, y + h / 2, z);
    body.linearDamping = 0.05; body.angularDamping = 0.1;
    body.allowSleep = true; body.sleepSpeedLimit = 0.3; body.sleepTimeLimit = 1;
    this._add(body, holder);
  }

  _debris(x, y, z) {
    const s = 0.22 + this.rand() * 0.2;
    const pal = [0xe8602c, 0xf2a03d, 0xc23b22, 0xf7c35f, 0x8a3a5c, 0xb85c38];
    const mat = new THREE.MeshLambertMaterial({ color: pal[Math.floor(this.rand() * pal.length)] });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    const body = new CANNON.Body({ mass: 0.8, material: this.mats.prop });
    body.addShape(new CANNON.Box(new CANNON.Vec3(s / 2, s / 2, s / 2)));
    body.position.set(x, y + s / 2, z);
    body.quaternion.setFromEuler(this.rand() * 3, this.rand() * 3, this.rand() * 3);
    body.allowSleep = true; body.sleepSpeedLimit = 0.3; body.sleepTimeLimit = 1;
    this._add(body, mesh);
  }

  _build() {
    const R = this.rand;
    const A = CFG.arena;
    const BARREL = [0xb8362a, 0xd9741e, 0x7a3a2a, 0xe0a030];

    // nasumicno mesto na terenu, van pocetnog koridora i van ivice arene
    const spot = (range) => {
      for (let i = 0; i < 40; i++) {
        const x = (R() * 2 - 1) * range, z = (R() * 2 - 1) * range;
        if (Math.hypot(x, z) < 14 || (Math.abs(x) < 10 && z > -62 && z < 16) || inWaterZone(x, z)) continue;
        return [x, z];
      }
      return [range, range];
    };

    // Kutije razbacane nasumicno po celoj areni (neke dvostruko slozene)
    for (let i = 0; i < 58; i++) {
      const [x, z] = spot(A - 32);
      const y = heightAt(x, z) + 0.02;
      this._crate(x, y, z, R() * Math.PI);
      if (R() < 0.3) this._crate(x + (R() - 0.5) * 0.3, y + 1.1, z + (R() - 0.5) * 0.3, R() * Math.PI);
    }
    // Pokoja kutija i bure nasumicno oko mesta sletanja svake rampe
    for (const r of RAMPS) {
      const ux = Math.sin(r.a), uz = -Math.cos(r.a);
      for (let i = 0; i < 6; i++) {
        const d = r.len + 5 + R() * 14, side = (R() * 2 - 1) * 8;
        const x = r.x + ux * d - uz * side, z = r.z + uz * d + ux * side;
        if (Math.abs(x) > A - 24 || Math.abs(z) > A - 24 || inWaterZone(x, z)) continue;
        const y = heightAt(x, z) + 0.02;
        if (R() < 0.7) this._crate(x, y, z, R() * Math.PI);
        else this._barrel(x, y, z, BARREL[Math.floor(R() * 4)]);
      }
    }
    // Burad po terenu
    for (let i = 0; i < 20; i++) {
      const [x, z] = spot(A - 32);
      this._barrel(x, heightAt(x, z) + 0.02, z, BARREL[Math.floor(R() * 4)]);
    }
    // Cunjevi koji oznacavaju stazu od pocetka ka prvoj rampi
    for (let i = 0; i < 12; i++) {
      for (const side of [-1, 1]) {
        const x = side * 7, z = -6 - i * 2.6;
        this._cone(x, heightAt(x, z) + 0.02, z);
      }
    }
    // Nekoliko slucajnih cunjeva
    for (let i = 0; i < 14; i++) {
      const [x, z] = spot(A - 32);
      this._cone(x, heightAt(x, z) + 0.02, z);
    }
    // Sitne kockice razasute po terenu
    for (let i = 0; i < 90; i++) {
      const [x, z] = spot(A - 40);
      if (Math.hypot(x, z) < 4) continue;
      this._debris(x, heightAt(x, z) + 0.02, z);
    }
  }

  sync(alpha) {
    for (const it of this.items) {
      const b = it.body;
      it.mesh.position.copy(b.interpolatedPosition);
      it.mesh.quaternion.copy(b.interpolatedQuaternion);
    }
  }

  reset() {
    for (const it of this.items) {
      const b = it.body;
      b.position.copy(it.home.p); b.quaternion.copy(it.home.q);
      b.previousPosition.copy(it.home.p); b.interpolatedPosition.copy(it.home.p);
      b.velocity.setZero(); b.angularVelocity.setZero(); b.force.setZero(); b.torque.setZero();
      b.wakeUp();
    }
  }
}

// ---------------- DRVECE (instancirano, staticki cilindri kao trupci) ----------------
export function createTrees(scene, world, assets, materials) {
  const R = rng(99);
  const variants = assets.trees;   // lista { parts, height, width }
  const placements = variants.map(() => []);
  const tries = 600;
  let placed = 0;
  for (let t = 0; t < tries && placed < 140; t++) {
    const lim = CFG.arena - 20;
    const x = (R() * 2 - 1) * lim, z = (R() * 2 - 1) * lim;
    if (Math.hypot(x, z) < 16 || inWaterZone(x, z, 2)) continue;
    if (Math.abs(x) < 8 && z < 0 && z > -55) continue;  // koridor prema prvoj rampi
    let blocked = false;
    for (const r of RAMPS) {
      const dx = x - r.x, dz = z - r.z;
      const ux = Math.sin(r.a), uz = -Math.cos(r.a);
      const u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
      if (u > -8 && u < r.len + 24 && Math.abs(v) < r.wid / 2 + 6) { blocked = true; break; }
    }
    if (blocked) continue;
    const vi = Math.floor(R() * variants.length);
    placements[vi].push({ x, z, s: 0.8 + R() * 0.7, rot: R() * Math.PI * 2, solid: true });
    placed++;
  }
  // gust pojas drveca uz nevidljivi zid (samo za izgled, bez kolizije - zid je iza njega)
  const wallM = CFG.arena - 15.5;
  const triCount = (v) => v.parts.reduce((a, p) => a + (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, 0);
  const light = variants.map((v, i) => i).filter((i) => triCount(variants[i]) < 1500);   // pojas koristi samo lagana drveca
  for (let s = -CFG.arena + 20; s <= CFG.arena - 20; s += 8) {
    for (const [x, z] of [[s, -wallM], [s, wallM], [-wallM, s], [wallM, s]]) {
      if (inWaterZone(x, z)) continue;
      const vi = light[Math.floor(R() * light.length)];
      placements[vi].push({ x: x + (R() - 0.5) * 2, z: z + (R() - 0.5) * 2, s: 1 + R() * 0.8, rot: R() * 6.28, solid: false });
    }
  }

  // drvece u mocvari: veliko drvo na ostrvu, nekoliko u plitkoj vodi i mrtva debla
  const dead = [];
  const swampGreen = [], swampPts = [];
  swampGreen.push({ x: ISLAND.x, z: ISLAND.z, s: 1.25, rot: R() * 6.28, solid: true });
  for (let t = 0, n = 0; t < 600 && n < 26; t++) {
    const th = R() * 6.28, rr = (0.4 + R() * 0.55) * LAKE.R * lakeWarp(th);
    const x = LAKE.x + Math.cos(th) * rr, z = LAKE.z + Math.sin(th) * rr;
    if (Math.hypot(x - ISLAND.x, z - ISLAND.z) < ISLAND.R + 3) continue;
    if (swampPts.some(([a, b]) => Math.hypot(a - x, b - z) < 8)) continue;
    swampPts.push([x, z]); n++;
    const o = { x, z, s: 0.8 + R() * 0.5, rot: R() * 6.28, solid: true };
    ((n % 3 !== 0 && assets.dead) ? dead : swampGreen).push(o);
  }
  swampGreen.forEach((o, i) => placements[i === 0 ? 0 : light[i % light.length]].push(o));

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const groups = variants.map((v, vi) => [v, placements[vi]]);
  if (assets.dead && dead.length) groups.push([assets.dead, dead]);
  groups.forEach(([v, list]) => {
    if (!list.length) return;
    for (const part of v.parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
      im.castShadow = true; im.receiveShadow = true;
      list.forEach((o, i) => {
        q.setFromAxisAngle(up, o.rot);
        p.set(o.x, heightAt(o.x, o.z) - 0.1, o.z);
        sc.setScalar(o.s);
        m4.compose(p, q, sc);
        im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true;
      scene.add(im);
    }
    // trupac kao staticki cilindar
    for (const o of list) {
      if (!o.solid) continue;
      const r = Math.max(0.3, v.width * o.s * 0.07), h = Math.min(4.5, v.height * o.s * 0.6);
      const body = new CANNON.Body({ mass: 0, material: materials.prop });
      body.addShape(new CANNON.Cylinder(r, r, h, 8));
      body.position.set(o.x, heightAt(o.x, o.z) + h / 2 - 0.1, o.z);
      world.addBody(body);
    }
  });
  return placed;
}
