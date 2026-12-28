// Vizuelni detalji mocvare (bez fizike): trska, rogoz, lokvanji, balvani, trupci, busenje trave.
import * as THREE from 'three';
import { LAKE, ISLAND, WATER_Y, lakeDist, lakeWarp, heightAt } from './terrain.js';

function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createSwamp(scene) {
  const R = rng(4242);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
  const place = (list, geo, mat, { shadow = false } = {}) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((o, i) => {
      e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e);
      m4.compose(p.set(o.x, o.y, o.z), q, sc.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
      im.setMatrixAt(i, m4);
    });
    im.castShadow = shadow; im.receiveShadow = true;
    scene.add(im);
    return im;
  };
  // nasumicna tacka u prstenu [r0,r1] (u jedinicama jezera: R = obala)
  const ring = (r0, r1, tries = 50) => {
    for (let t = 0; t < tries; t++) {
      const th = R() * Math.PI * 2, rr = (r0 + R() * (r1 - r0)) * lakeWarp(th);
      const x = LAKE.x + Math.cos(th) * rr, z = LAKE.z + Math.sin(th) * rr;
      return [x, z];
    }
  };
  const land = (x, z) => heightAt(x, z);

  // ---- trska + rogoz ----
  const reeds = [], cats = [];
  for (let i = 0; i < 800; i++) {
    const [x, z] = ring(LAKE.R - 4, LAKE.R + 5);
    const s = 0.9 + R() * 1.1, y = land(x, z);
    reeds.push({ x, y, z, sy: s, rx: (R() - 0.5) * 0.2, rz: (R() - 0.5) * 0.2 });
    if (R() < 0.35) cats.push({ x: x + 0.04, y: y + 1.25 * s, z, sy: 1 });
  }
  for (let i = 0; i < 200; i++) {                   // trska i u plitkoj vodi usred jezera
    const [x, z] = ring(0.55 * LAKE.R, LAKE.R - 5);
    if (land(x, z) < -1.0) continue;
    reeds.push({ x, y: land(x, z), z, sy: 0.9 + R() * 0.9, rx: (R() - 0.5) * 0.2, rz: (R() - 0.5) * 0.2 });
  }
  const reedGeo = new THREE.ConeGeometry(0.06, 1.3, 4); reedGeo.translate(0, 0.65, 0);
  place(reeds, reedGeo, new THREE.MeshLambertMaterial({ color: 0x77802f }));
  const catGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.38, 6);
  place(cats, catGeo, new THREE.MeshLambertMaterial({ color: 0x4a2f1c }));

  // ---- lokvanji (plutaju na povrsini) + cvetovi ----
  const pads = [], flowers = [];
  for (let i = 0; i < 260; i++) {
    const [x, z] = ring(2, LAKE.R - 3);
    if (Math.hypot(x - ISLAND.x, z - ISLAND.z) < ISLAND.R + 1.5 || land(x, z) > WATER_Y - 0.15) continue;
    const s = 0.5 + R() * 0.5;
    pads.push({ x, y: WATER_Y + 0.04, z, sx: s, sz: s, ry: R() * 6 });
    if (R() < 0.18) flowers.push({ x: x + 0.1, y: WATER_Y + 0.12, z: z + 0.1 });
  }
  const padGeo = new THREE.CircleGeometry(0.7, 9); padGeo.rotateX(-Math.PI / 2);
  place(pads, padGeo, new THREE.MeshLambertMaterial({ color: 0x4f9a3a, side: THREE.DoubleSide }));
  place(flowers, new THREE.SphereGeometry(0.13, 6, 4), new THREE.MeshLambertMaterial({ color: 0xf6a3c6, emissive: 0x401020 }));

  // ---- balvani oko obale i ostrva ----
  const rocks = [];
  for (let i = 0; i < 60; i++) {
    let x, z;
    if (i < 14) { const th = R() * 6.28, r = ISLAND.R + 0.5 + R() * 2; x = ISLAND.x + Math.cos(th) * r; z = ISLAND.z + Math.sin(th) * r; }
    else [x, z] = ring(LAKE.R - 6, LAKE.R + 3);
    const s = 0.35 + R() * 0.7;
    rocks.push({ x, y: land(x, z) + 0.05 * s, z, sx: s * 1.3, sy: s * 0.8, sz: s, ry: R() * 6, rx: (R() - 0.5) * 0.4 });
  }
  place(rocks, new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshLambertMaterial({ color: 0x6d6153, flatShading: true }), { shadow: true });

  // ---- oboreni trupci na obali (samo za izgled) ----
  const logs = [];
  for (let i = 0; i < 14; i++) {
    const [x, z] = ring(LAKE.R - 2, LAKE.R + 1.5);
    logs.push({ x, y: land(x, z) + 0.18, z, ry: R() * 6, rz: Math.PI / 2, sy: 3 + R() * 2.5 });
  }
  const logGeo = new THREE.CylinderGeometry(0.22, 0.26, 1, 7);
  place(logs, logGeo, new THREE.MeshLambertMaterial({ color: 0x5a3d28 }), { shadow: true });

  // ---- busenje trave i zbunje (ostrvo + obala) ----
  const tufts = [];
  for (let i = 0; i < 320; i++) {
    let x, z;
    if (i < 90) { const th = R() * 6.28, r = R() * ISLAND.R * 1.1; x = ISLAND.x + Math.cos(th) * r; z = ISLAND.z + Math.sin(th) * r; }
    else [x, z] = ring(LAKE.R + 1, LAKE.R + 9);
    if (land(x, z) < WATER_Y + 0.05) continue;
    const s = 0.7 + R() * 1.1;
    tufts.push({ x, y: land(x, z), z, sx: s, sy: s, sz: s, ry: R() * 6 });
  }
  const tuftGeo = new THREE.ConeGeometry(0.45, 0.85, 5); tuftGeo.translate(0, 0.42, 0);
  place(tufts, tuftGeo, new THREE.MeshLambertMaterial({ color: 0x55803a, flatShading: true }));
}
