import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stripNonMesh } from '../core/assets.js';
import { heightAt, waterDepthAt, inMud } from '../world/terrain.js';

const S = 0.75;  // model scale (car ends up ~4.3 m long)
const UP = new THREE.Vector3(0, 1, 0);

export class Jeep {
  constructor(scene, world, jeepScene, materials) {
    this.scene = scene; this.world = world;
    this.boost = 1;  // 0..1 boost energy
    this.boosting = false;
    this.handbrake = false;
    this.terrain = 'sand';  // 'sand' | 'water' | 'mud'
    this.steer = 0;
    this.speed = 0;  // m/s, positive = forward
    this.grounded = false;
    this.flippedTime = 0;

    stripNonMesh(jeepScene);
    jeepScene.updateMatrixWorld(true);

    // 1) find the wheels in model space
    const meshes = [];
    jeepScene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const info = meshes.map((m) => {
      const b = new THREE.Box3().setFromObject(m);
      return { m, c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()) };
    });
    const tyres = info.filter((i) => i.s.x < 0.4 && i.s.y > 0.55 && i.s.y < 0.9 && i.s.z > 0.55 && i.s.z < 0.9 && i.c.y < 0.7);
    if (tyres.length !== 4) console.warn('expected 4 wheels, found:', tyres.length);

    const wheelCenters = tyres.map((t) => t.c.clone());
    const radius = tyres.reduce((a, t) => a + (t.s.y + t.s.z) / 4, 0) / tyres.length;
    const mid = wheelCenters.reduce((a, c) => a.add(c), new THREE.Vector3()).multiplyScalar(1 / wheelCenters.length);

    // 2) split the wheel parts (tyre + rim) into their own groups
    const wheelGroups = wheelCenters.map((c) => {
      const pivot = new THREE.Group();
      pivot.position.copy(c);
      jeepScene.add(pivot);
      jeepScene.updateMatrixWorld(true);
      for (const i of info) {
        if (i.c.distanceTo(c) < 0.45 && i.s.x < 0.5 && i.s.y < 0.9 && i.s.z < 0.9) pivot.attach(i.m);
      }
      jeepScene.remove(pivot);
      pivot.position.set(0, 0, 0);
      const inner = new THREE.Group();  // model scale
      inner.scale.setScalar(S);
      inner.add(pivot);
      const outer = new THREE.Group();
      outer.add(inner);
      scene.add(outer);
      return outer;
    });
    this.wheelGroups = wheelGroups;

    // 3) body: 203 small meshes merged by material (fewer draw calls)
    mergeByMaterial(jeepScene);
    jeepScene.position.set(-mid.x, 0, -mid.z);
    const bodyInner = new THREE.Group();
    bodyInner.scale.setScalar(S);
    bodyInner.add(jeepScene);
    jeepScene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    wheelGroups.forEach((g) => g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }));
    const bodyHolder = new THREE.Group();
    bodyHolder.add(bodyInner);
    this.visual = new THREE.Group();
    this.visual.add(bodyHolder);
    scene.add(this.visual);
    this.bodyHolder = bodyHolder;
    this.modelWheelY = (wheelCenters.reduce((a, c) => a + c.y, 0) / 4);

    // 4) physics body and RaycastVehicle
    const chassis = new CANNON.Body({ mass: 220, material: materials.car });
    // box is raised (+0.55) so the chassis does not scrape the ground, wheels rely on the raycast
    chassis.addShape(new CANNON.Box(new CANNON.Vec3(0.8, 0.34, 1.65)), new CANNON.Vec3(0, 0.55, 0));
    chassis.linearDamping = 0.02;
    chassis.angularDamping = 0.35;
    chassis.allowSleep = false;
    this.chassis = chassis;
    world.addBody(chassis);

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: chassis, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2,
    });
    this.connY = 0;
    const opts = {
      radius: radius * S,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      suspensionStiffness: 50,
      suspensionRestLength: 0.36,
      maxSuspensionTravel: 0.42,
      maxSuspensionForce: 1e5,
      dampingRelaxation: 3.2,
      dampingCompression: 5.5,
      frictionSlip: 4.5,
      rollInfluence: 0.03,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };
    this.front = []; this.rear = [];
    wheelCenters.forEach((c, i) => {
      const x = (c.x - mid.x) * S, z = (c.z - mid.z) * S;  // model front points to -Z
      this.vehicle.addWheel({ ...opts, chassisConnectionPointLocal: new CANNON.Vec3(x, this.connY, z) });
      if (z < 0) this.front.push(i); else this.rear.push(i);
    });
    this.vehicle.addToWorld(world);
    this.radius = radius * S;
    this.gripSlip = opts.frictionSlip;

    // 5) exhaust flames (boost)
    this.flames = [];
    for (const side of [-1, 1]) {
      const g = new THREE.ConeGeometry(0.11, 1, 8, 1, true); g.translate(0, 0.5, 0);
      const outer = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
        color: 0xff7a1a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const g2 = new THREE.ConeGeometry(0.06, 0.7, 8, 1, true); g2.translate(0, 0.35, 0);
      const inner = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({
        color: 0xffe9a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const f = new THREE.Group();
      f.add(outer); f.add(inner);
      f.rotation.x = Math.PI / 2;  // tip points to +Z (backwards)
      f.position.set(side * 0.42, -0.12, 2.05);
      f.visible = false;
      this.visual.add(f);
      this.flames.push(f);
    }
  }

  // called once after the first sim steps, snaps the visual model onto the wheels
  calibrate() {
    const susp = this.vehicle.wheelInfos.reduce((a, w) => a + w.suspensionLength, 0) / 4;
    const wheelLocalY = this.connY - susp;
    this.bodyHolder.position.y = wheelLocalY - this.modelWheelY * S;
  }

  reset(x = 0, z = 0, heading = 0) {
    const c = this.chassis;
    c.position.set(x, heightAt(x, z) + 1.4, z);
    c.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), heading);
    c.previousPosition.copy(c.position); c.interpolatedPosition.copy(c.position);
    c.previousQuaternion.copy(c.quaternion); c.interpolatedQuaternion.copy(c.quaternion);
    c.velocity.setZero(); c.angularVelocity.setZero(); c.force.setZero(); c.torque.setZero();
    this.boost = 1; this.steer = 0; this.flippedTime = 0;
    for (let i = 0; i < 4; i++) { this.vehicle.applyEngineForce(0, i); this.vehicle.setBrake(0, i); this.vehicle.setSteeringValue(0, i); }
  }

  // F: put the car back on its wheels, same spot and heading
  flip() {
    const c = this.chassis;
    const f = this.forwardDir();
    let heading = this.lastHeading || 0;
    if (Math.hypot(f.x, f.z) > 0.25) heading = Math.atan2(-f.x, -f.z);
    this.lastHeading = heading;
    const x = c.position.x, z = c.position.z;
    c.position.set(x, Math.max(c.position.y, heightAt(x, z)) + 1.3, z);
    c.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), heading);
    c.previousPosition.copy(c.position); c.interpolatedPosition.copy(c.position);
    c.previousQuaternion.copy(c.quaternion); c.interpolatedQuaternion.copy(c.quaternion);
    c.velocity.setZero(); c.angularVelocity.setZero(); c.force.setZero(); c.torque.setZero();
    this.flippedTime = 0; this.steer = 0;
    c.wakeUp();
  }

  forwardDir(out = new THREE.Vector3()) {
    const q = this.chassis.quaternion;
    return out.set(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
  }

  update(dt, input) {
    const ch = this.chassis, v = this.vehicle;
    const fwd = this.forwardDir();
    const vel = new THREE.Vector3(ch.velocity.x, ch.velocity.y, ch.velocity.z);
    this.speed = vel.dot(fwd);
    const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(ch.quaternion.x, ch.quaternion.y, ch.quaternion.z, ch.quaternion.w));
    this.grounded = v.wheelInfos.filter((w) => w.isInContact).length;

    // boost
    const wantBoost = input.boost && this.boost > 0.02 && input.up;
    this.boosting = wantBoost;
    if (wantBoost) this.boost = Math.max(0, this.boost - dt / 2.6);
    else this.boost = Math.min(1, this.boost + dt / 6);

    // throttle / brake
    const maxSpeed = this.boosting ? 36 : 23;
    let engine = 0, brake = 0;
    const throttle = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    if (throttle > 0) {
      if (this.speed < -1) brake = 40; else engine = this.speed < maxSpeed ? 900 : 0;
    } else if (throttle < 0) {
      if (this.speed > 1) brake = 45; else engine = this.speed > -9 ? -650 : 0;
    } else {
      brake = 4;
    }
    for (let i = 0; i < 4; i++) { v.applyEngineForce(engine, i); v.setBrake(brake, i); }
    if (this.boosting) {
      // extra push along the heading, fades as speed nears the limit
      const k = THREE.MathUtils.clamp((maxSpeed - this.speed) / 6, 0, 1);
      const f = fwd.clone().multiplyScalar(ch.mass * 12 * k);
      ch.applyForce(new CANNON.Vec3(f.x, f.y, f.z));  // no application point: force through the center of mass, no torque
    }

    // steering: smaller angle at higher speed
    // steering angle drops with speed (otherwise the car spins at 100+ km/h)
    const sp = Math.abs(this.speed);
    const maxSteer = Math.min(0.55, Math.max(0.03, 16 * 2.5 / Math.max(1, sp * sp)));  // lateral accel <= ~16 m/s²
    const axis = input.steerAxis != null ? input.steerAxis : ((input.left ? 1 : 0) - (input.right ? 1 : 0));  // joystick gives analog steering
    const target = axis * maxSteer;
    this.steer += (target - this.steer) * Math.min(1, dt * (sp > 20 ? 5 : 9));
    for (const i of this.front) v.setSteeringValue(this.steer, i);

    // handbrake (Space): rear wheels slide, car drifts
    const hb = !!input.handbrake && this.grounded >= 1;
    this.handbrake = hb;
    for (const i of this.rear) {
      v.wheelInfos[i].frictionSlip = hb ? this.gripSlip * 0.18 : this.gripSlip;
      if (hb) { v.setBrake(5, i); v.applyEngineForce(engine * 0.5, i); }
    }
    if (hb && sp > 5) {
      // arcade drift: steering turns the nose extra, speed bleeds off slowly
      const dir = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      ch.angularVelocity.y += dir * dt * 4.5 * Math.min(1, sp / 12);
      ch.velocity.x *= 1 - dt * 0.25; ch.velocity.z *= 1 - dt * 0.25;
    }

    // water and mud: drag and a weaker engine
    const px = ch.position.x, pz = ch.position.z;
    const wd = waterDepthAt(px, pz), muddy = inMud(px, pz) && ch.position.y < 0.9;
    this.terrain = wd > 0.12 && ch.position.y < 0.5 ? 'water' : muddy ? 'mud' : 'sand';
    if (this.terrain !== 'sand') {
      const drag = this.terrain === 'water' ? 1.1 + wd * 0.9 : 1.5;
      const k = Math.max(0, 1 - dt * drag);
      ch.velocity.x *= k; ch.velocity.z *= k;
      ch.angularVelocity.y *= Math.max(0, 1 - dt * 1.2);
      if (this.terrain === 'mud') for (let i = 0; i < 4; i++) v.applyEngineForce(engine * 0.75, i);
    }

    // ground stability: less side slip and over-rotation
    if (this.grounded >= 1) {
      const quat = new THREE.Quaternion(ch.quaternion.x, ch.quaternion.y, ch.quaternion.z, ch.quaternion.w);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
      const lat = vel.dot(right);
      const grip = Math.min(1, dt * (this.boosting ? 6 : 3.5)) * (this.grounded >= 3 ? 1 : 0.5) * (this.handbrake ? 0.12 : 1);
      ch.velocity.x -= right.x * lat * grip; ch.velocity.y -= right.y * lat * grip; ch.velocity.z -= right.z * lat * grip;
      // cap yaw rate (about 1.6 rad/s at high speed)
      const yawMax = this.handbrake ? 3.2 : Math.min(2.2, 16 / Math.max(1, sp));
      if (Math.abs(ch.angularVelocity.y) > yawMax) ch.angularVelocity.y *= Math.max(0, 1 - dt * 10);
      // damp roll so fast turns don't flip the car
      const rollW = ch.angularVelocity.x * fwd.x + ch.angularVelocity.y * fwd.y + ch.angularVelocity.z * fwd.z;
      const rk = Math.min(1, dt * 4);
      ch.angularVelocity.x -= fwd.x * rollW * rk; ch.angularVelocity.y -= fwd.y * rollW * rk; ch.angularVelocity.z -= fwd.z * rollW * rk;
    }

    // air control: A/D turn a bit, nose auto-aligns with the flight path
    if (this.grounded === 0) {
      const quat = new THREE.Quaternion(ch.quaternion.x, ch.quaternion.y, ch.quaternion.z, ch.quaternion.w);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
      const pitch = (input.up ? 1 : 0) - (input.down ? 1 : 0);  // W lowers the nose
      const yaw = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      // pitch is limited (+-35°), otherwise W in a long jump points the nose straight down
      const pitchAng = Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1));
      const canPitch = (pitch > 0 && pitchAng > -0.6) || (pitch < 0 && pitchAng < 0.6);
      // yaw in the air is limited (~17° off the flight path) so it doesn't land sideways
      let sinErr = 0;
      const vxz = Math.hypot(vel.x, vel.z), fxz = Math.hypot(fwd.x, fwd.z);
      if (vxz > 4 && fxz > 0.2) sinErr = (fwd.z * vel.x - fwd.x * vel.z) / (vxz * fxz);  // + : flight path is left of the nose
      const yawOk = Math.abs(sinErr) < 0.3 || Math.sign(yaw) === Math.sign(sinErr);
      const a = right.multiplyScalar(0).addScaledVector(UP, (yawOk ? yaw : 0) * dt * 1.6);
      a.y += sinErr * dt * 5.0;
      // gently align the nose with the flight path and level the roll (arcade feel)
      if (vel.length() > 4) {
        const vd = vel.clone().normalize();
        a.addScaledVector(new THREE.Vector3().crossVectors(fwd, vd), dt * 1.6);
      }
      a.addScaledVector(new THREE.Vector3().crossVectors(upv, UP), dt * 3.0);
      const damp = Math.max(0, 1 - dt * 2.2);  // rotation damping in the air
      ch.angularVelocity.x = ch.angularVelocity.x * damp + a.x;
      ch.angularVelocity.y = ch.angularVelocity.y * damp + a.y;
      ch.angularVelocity.z = ch.angularVelocity.z * damp + a.z;
      // strong roll damping, car lands on its wheels not its side
      const rw = ch.angularVelocity.x * fwd.x + ch.angularVelocity.y * fwd.y + ch.angularVelocity.z * fwd.z;
      const rr = Math.min(1, dt * 6);
      ch.angularVelocity.x -= fwd.x * rw * rr; ch.angularVelocity.y -= fwd.y * rw * rr; ch.angularVelocity.z -= fwd.z * rw * rr;
    }

    // safety cap on angular speed (avoids numerical explosions)
    const w2 = ch.angularVelocity.lengthSquared();
    if (w2 > 49) ch.angularVelocity.scale(7 / Math.sqrt(w2), ch.angularVelocity);

    // flipped?
    if (upv.y < 0.25 && Math.abs(this.speed) < 3) this.flippedTime += dt; else this.flippedTime = 0;
  }

  // visual sync (interpolated state for smooth rendering)
  sync(time) {
    const ch = this.chassis;
    const ip = ch.interpolatedPosition, iq = ch.interpolatedQuaternion;
    this.visual.position.set(ip.x, ip.y, ip.z);
    this.visual.quaternion.set(iq.x, iq.y, iq.z, iq.w);

    const cq = new THREE.Quaternion(ch.quaternion.x, ch.quaternion.y, ch.quaternion.z, ch.quaternion.w);
    const cqInv = cq.clone().invert();
    const iqT = this.visual.quaternion;
    const tmp = new THREE.Vector3(), q = new THREE.Quaternion();
    for (let i = 0; i < 4; i++) {
      const wi = this.vehicle.wheelInfos[i];
      const contact = wi.isInContact;  // updateWheelTransform() resets this flag
      this.vehicle.updateWheelTransform(i);
      wi.isInContact = contact;
      const t = wi.worldTransform;
      tmp.set(t.position.x - ch.position.x, t.position.y - ch.position.y, t.position.z - ch.position.z).applyQuaternion(cqInv);
      q.set(t.quaternion.x, t.quaternion.y, t.quaternion.z, t.quaternion.w);
      q.premultiply(cqInv);
      const g = this.wheelGroups[i];
      g.position.copy(tmp).applyQuaternion(iqT).add(this.visual.position);
      g.quaternion.copy(iqT).multiply(q);
    }

    // flames
    for (const f of this.flames) {
      f.visible = this.boosting;
      if (this.boosting) {
        const flick = 1.4 + Math.sin(time * 60 + f.position.x * 10) * 0.35 + Math.random() * 0.3;
        f.children[0].scale.set(1, flick, 1);
        f.children[1].scale.set(1, flick * 0.8, 1);
      }
    }
  }
}

// merges every mesh under `root` (in its local space) by material
function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    let g = m.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const key = m.material.uuid;
    if (!groups.has(key)) groups.set(key, { material: m.material, geos: [] });
    groups.get(key).geos.push(g);
    m.parent.remove(m);
  }
  // drop empty node groups
  for (const c of [...root.children]) root.remove(c);
  for (const { material, geos } of groups.values()) {
    root.add(new THREE.Mesh(mergeGeometries(geos, false), material));
  }
}
