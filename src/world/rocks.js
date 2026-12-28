// Zidovi od sanduka (instancirano), veliko stenje (staticno), srednje i sitno kamenje (dinamicko).
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { heightAt, RAMPS, inWaterZone, WALLS, MOUNTAIN, riverDist } from './terrain.js';
import { CFG } from '../core/config.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class Structures {
  constructor(scene, world, assets, mats) {
    this.scene = scene; this.world = world; this.mats = mats;
    this.R = rng(31337);
    this.dyn = [];            // { body, home:{p,q}, ... }
    this.groups = [];         // instancirane grupe: { mesh|meshes, bodies, kind }
    this._m = new THREE.Matrix4(); this._o = new THREE.Matrix4();
    this._p = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(1, 1, 1);
    this._buildWalls(assets);
    this._buildRocks();
    this._buildMountain(assets);
  }

  _body(shape, mass, x, y, z) {
    const b = new CANNON.Body({ mass, material: this.mats.prop });
    b.addShape(shape);
    b.position.set(x, y, z);
    if (mass > 0) {
      b.linearDamping = 0.05; b.angularDamping = 0.15;
      b.allowSleep = true; b.sleepSpeedLimit = 0.3; b.sleepTimeLimit = 1;
    }
    this.world.addBody(b);
    return b;
  }

  // ---- zidovi: running bond od sanduka (1.1 m), pocinju "usnuli" da se ne tresu ----
  _buildWalls(assets) {
    const SZ = 1.1, GAP = 0.012, COLS = 9, ROWS = 6, step = SZ + GAP;
    const bodies = [];
    for (const w of WALLS) {
      const tx = Math.cos(w.tan), tz = Math.sin(w.tan);      // pravac zida
      for (let r = 0; r < ROWS; r++) {
        const off = (r % 2) * 0.5;
        const n = r % 2 ? COLS - 1 : COLS;
        for (let c = 0; c < n; c++) {
          const u = (c - (n - 1) / 2) * step + (r % 2 ? 0 : 0);
          const b = this._body(new CANNON.Box(new CANNON.Vec3(SZ / 2, SZ / 2, SZ / 2)), 4,
            w.x + tx * u, w.y + SZ / 2 + 0.02 + r * (SZ + 0.004), w.z + tz * u);
          b.kind = 'crate';
          b.quaternion.setFromEuler(0, -w.tan, 0);
          b.sleep();
          bodies.push(b);
          this.dyn.push({ body: b, home: { p: b.position.clone(), q: b.quaternion.clone() }, sleepAtHome: true });
        }
      }
    }
    // jedan InstancedMesh po delu modela sanduka
    const meshes = assets.crate.parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, bodies.length);
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      this.scene.add(im);
      return im;
    });
    this.groups.push({ meshes, bodies, offsetY: -SZ / 2 });
  }

  // ---- kamenje ----
  _spot(range = CFG.arena - 28) {
    const R = this.R;
    for (let t = 0; t < 200; t++) {
      const x = (R() * 2 - 1) * range, z = (R() * 2 - 1) * range;
      if (Math.hypot(x, z) < 16 || (Math.abs(x) < 11 && z > -66 && z < 18) || inWaterZone(x, z, 1)) continue;
      if (WALLS.some((w) => Math.hypot(x - w.x, z - w.z) < w.R + 8)) continue;
      let bad = false;
      for (const r of RAMPS) {
        const dx = x - r.x, dz = z - r.z, ux = Math.sin(r.a), uz = -Math.cos(r.a);
        const u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
        if (u > -8 && u < r.len + 26 && Math.abs(v) < r.wid / 2 + 6) { bad = true; break; }
      }
      if (!bad) return [x, z];
    }
    return [60, 60];
  }

  _buildRocks() {
    const R = this.R;
    const palette = [0x8c7f70, 0x9a8b78, 0x75695d, 0xa39078, 0x6d6258];
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshLambertMaterial({ flatShading: true });
    const col = new THREE.Color();

    // velike stene (staticne): sfere sa vizuelno spljostenim kamenom
    const big = [];
    for (let i = 0; i < 14; i++) {
      const [x, z] = this._spot();
      const r = 1.3 + R() * 1.7;
      big.push({ x, z, r, sx: 1 + R() * 0.4, sy: 0.7 + R() * 0.3, sz: 1 + R() * 0.4, ry: R() * 6 });
    }
    const bigMesh = new THREE.InstancedMesh(geo, mat, big.length);
    bigMesh.castShadow = bigMesh.receiveShadow = true; bigMesh.frustumCulled = false;
    big.forEach((o, i) => {
      const y = heightAt(o.x, o.z) + o.r * 0.55;
      this._q.setFromEuler(new THREE.Euler(0, o.ry, 0));
      this._m.compose(this._p.set(o.x, y, o.z), this._q, this._s.set(o.r * o.sx, o.r * o.sy, o.r * o.sz));
      bigMesh.setMatrixAt(i, this._m);
      bigMesh.setColorAt(i, col.setHex(palette[i % palette.length]));
      const b = new CANNON.Body({ mass: 0, material: this.mats.prop });
      b.addShape(new CANNON.Sphere(o.r * 0.82));
      b.position.set(o.x, y, o.z);
      this.world.addBody(b);
    });
    this.scene.add(bigMesh);

    // srednje (pokretno, teze) i sitno kamenje
    const make = (n, rMin, rMax, mass, margin, spotFn = () => this._spot(), asleep = false) => {
      const items = [];
      for (let i = 0; i < n; i++) {
        const [x, z] = spotFn();
        const r = rMin + R() * (rMax - rMin);
        const b = this._body(new CANNON.Sphere(r * 0.85), mass * (r / rMax) ** 3, x, heightAt(x, z) + r + margin, z);
        b.quaternion.setFromEuler(R() * 3, R() * 3, R() * 3);
        if (asleep) b.sleep();
        const k = { body: b, sleepAtHome: asleep, home: { p: b.position.clone(), q: b.quaternion.clone() }, r, sx: 1 + R() * 0.3, sy: 0.75 + R() * 0.25, sz: 1 + R() * 0.3 };
        items.push(k); this.dyn.push(k);
      }
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      items.forEach((k, i) => im.setColorAt(i, col.setHex(palette[i % palette.length])));
      this.scene.add(im);
      this.groups.push({ rocks: items, mesh: im });
    };
    make(14, 0.55, 0.9, 120, 0.02);      // srednje - mogu da se gurnu
    make(70, 0.16, 0.32, 6, 0.02);       // kamencici
    this._rockMaker = make; this._palette = palette; this._rockGeo = geo; this._rockMat = mat;
  }

  // ---- planina: stene, sanduci, kamencici i sitni vizuelni detalji ----
  _mspot(rMin = 0.2, rMax = 0.92) {
    const R = this.R, M = MOUNTAIN;
    for (let t = 0; t < 300; t++) {
      const th = R() * Math.PI * 2, d = M.R * (rMin + (rMax - rMin) * Math.sqrt(R()));
      const x = M.x + Math.cos(th) * d, z = M.z + Math.sin(th) * d;
      if (Math.abs(x) > CFG.arena - 22 || Math.abs(z) > CFG.arena - 22) continue;
      if (riverDist(x, z) < 15) continue;
      if (x > -126 && x < -94 && z > 104 && z < 120 && d < M.plateau + 6) continue;      // skakaonica na vrhu
      return [x, z];
    }
    return [M.x, M.z + M.R * 0.5];
  }

  _buildMountain(assets) {
    const R = this.R, col = new THREE.Color();
    const palette = this._palette, geo = this._rockGeo, mat = this._rockMat;

    // velike stene (staticne)
    const big = [];
    for (let i = 0; i < 34; i++) { const [x, z] = this._mspot(0.15, 0.95); big.push({ x, z, r: 1.1 + R() * 2.4, sx: 1 + R() * 0.4, sy: 0.7 + R() * 0.3, sz: 1 + R() * 0.4, ry: R() * 6 }); }
    const bigMesh = new THREE.InstancedMesh(geo, mat, big.length);
    bigMesh.castShadow = bigMesh.receiveShadow = true; bigMesh.frustumCulled = false;
    big.forEach((o, i) => {
      const y = heightAt(o.x, o.z) + o.r * 0.45;
      this._q.setFromEuler(new THREE.Euler((R() - 0.5) * 0.4, o.ry, (R() - 0.5) * 0.4));
      this._m.compose(this._p.set(o.x, y, o.z), this._q, this._s.set(o.r * o.sx, o.r * o.sy, o.r * o.sz));
      bigMesh.setMatrixAt(i, this._m);
      bigMesh.setColorAt(i, col.setHex(palette[i % palette.length]));
      const b = new CANNON.Body({ mass: 0, material: this.mats.prop });
      b.addShape(new CANNON.Sphere(o.r * 0.8));
      b.position.set(o.x, y, o.z);
      this.world.addBody(b);
    });
    this.scene.add(bigMesh);

    // srednje i sitno kamenje koje se pomera (pocinje "usnulo" da se ne skotrlja samo od sebe)
    this._rockMaker(16, 0.55, 0.9, 120, 0.02, () => this._mspot(0.15, 0.95), true);
    this._rockMaker(60, 0.16, 0.32, 6, 0.02, () => this._mspot(0.12, 0.95), true);

    // nekoliko sanduka razbacanih po padini (instancirano kao zidovi)
    const SZ = 1.1, cb = [];
    for (let i = 0; i < 18; i++) {
      const [x, z] = this._mspot(0.18, 0.9);
      const b = this._body(new CANNON.Box(new CANNON.Vec3(SZ / 2, SZ / 2, SZ / 2)), 12, x, heightAt(x, z) + SZ / 2 + 0.05, z);
      b.kind = 'crate';
      b.quaternion.setFromEuler(0, R() * 6, 0);
      b.sleep();
      cb.push(b);
      this.dyn.push({ body: b, home: { p: b.position.clone(), q: b.quaternion.clone() }, sleepAtHome: true });
    }
    const meshes = assets.crate.parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, cb.length);
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      this.scene.add(im);
      return im;
    });
    this.groups.push({ meshes, bodies: cb, offsetY: -SZ / 2 });

    // vizuelni detalji bez fizike: sitno kamenje (scree) i suvo rastinje
    const pebbles = new THREE.InstancedMesh(geo, mat, 420);
    pebbles.receiveShadow = true; pebbles.frustumCulled = false;
    for (let i = 0; i < 420; i++) {
      const [x, z] = this._mspot(0.1, 0.97), s = 0.08 + R() * 0.3;
      this._q.setFromEuler(new THREE.Euler(R() * 3, R() * 3, R() * 3));
      this._m.compose(this._p.set(x, heightAt(x, z) + s * 0.3, z), this._q, this._s.set(s * 1.3, s * 0.8, s));
      pebbles.setMatrixAt(i, this._m);
      pebbles.setColorAt(i, col.setHex(palette[i % palette.length]));
    }
    this.scene.add(pebbles);
    const tg = new THREE.ConeGeometry(0.4, 0.9, 5); tg.translate(0, 0.45, 0);
    const tufts = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial({ color: 0x9a8a4a, flatShading: true }), 260);
    tufts.frustumCulled = false;
    for (let i = 0; i < 260; i++) {
      const [x, z] = this._mspot(0.1, 0.9), s = 0.6 + R() * 1.0;
      this._q.setFromEuler(new THREE.Euler(0, R() * 6, 0));
      this._m.compose(this._p.set(x, heightAt(x, z), z), this._q, this._s.set(s, s * (0.8 + R() * 0.8), s));
      tufts.setMatrixAt(i, this._m);
    }
    this.scene.add(tufts);
  }

  sync() {
    const m = this._m, o = this._o;
    for (const g of this.groups) {
      if (g.rocks) {
        g.rocks.forEach((k, i) => {
          const b = k.body;
          m.compose(this._p.copy(b.interpolatedPosition), this._q.copy(b.interpolatedQuaternion), this._s.set(k.r * k.sx, k.r * k.sy, k.r * k.sz));
          g.mesh.setMatrixAt(i, m);
        });
        g.mesh.instanceMatrix.needsUpdate = true;
      } else {
        o.makeTranslation(0, g.offsetY, 0);
        g.bodies.forEach((b, i) => {
          m.compose(this._p.copy(b.interpolatedPosition), this._q.copy(b.interpolatedQuaternion), this._s.set(1, 1, 1)).multiply(o);
          for (const im of g.meshes) im.setMatrixAt(i, m);
        });
        for (const im of g.meshes) im.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // usnuli objekti se bude pre nego sto auto stigne - inace se ponasaju kao zid koji ne popusta
  wakeNear(p, r = 15) {
    const r2 = r * r;
    for (const it of this.dyn) {
      if (!it.sleepAtHome) continue;
      const b = it.body;
      const dx = b.position.x - p.x, dz = b.position.z - p.z;
      if (dx * dx + dz * dz < r2 && b.sleepState !== 0) b.wakeUp();
    }
  }

  reset() {
    for (const it of this.dyn) {
      const b = it.body;
      b.position.copy(it.home.p); b.quaternion.copy(it.home.q);
      b.previousPosition.copy(it.home.p); b.interpolatedPosition.copy(it.home.p);
      b.previousQuaternion.copy(it.home.q); b.interpolatedQuaternion.copy(it.home.q);
      b.velocity.setZero(); b.angularVelocity.setZero(); b.force.setZero(); b.torque.setZero();
      if (it.sleepAtHome) b.sleep(); else b.wakeUp();
    }
  }
}
