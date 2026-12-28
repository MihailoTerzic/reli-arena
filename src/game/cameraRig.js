// chase camera (GTA style), mouse look
import * as THREE from 'three';
import { heightAt } from '../world/terrain.js';

export class CameraRig {
  constructor(camera, canvas, lockHintEl) {
    this.camera = camera;
    this.canvas = canvas;
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 0, locked: false };
    this.snapNext = true;  // after a reset, no smoothing
    this.head = 0;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this._f = new THREE.Vector3(); this._p = new THREE.Vector3(); this._want = new THREE.Vector3(); this._la = new THREE.Vector3();
    this._bindMouse(lockHintEl);
  }

  snap() { this.snapNext = true; }

  _bindMouse(lockHint) {
    const { canvas, orbit } = this;
    canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== canvas) { try { canvas.requestPointerLock(); } catch (e) { /* ignore */ } }
    });
    document.addEventListener('pointerlockchange', () => {
      orbit.locked = document.pointerLockElement === canvas;
      if (lockHint) lockHint.style.opacity = orbit.locked ? 0 : 1;
    });
    document.addEventListener('mousemove', (e) => {
      if (!orbit.locked) return;
      orbit.yaw += e.movementX * 0.0018;         // mouse left -> look left
      orbit.pitch = Math.min(0.9, Math.max(-0.2, orbit.pitch + e.movementY * 0.0013));
      orbit.idle = 0;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      orbit.zoom = Math.min(2, Math.max(0.55, orbit.zoom * (1 + e.deltaY * 0.001)));
      orbit.idle = 0;
    }, { passive: false });
    canvas.style.cursor = 'pointer';
  }

  // returns the car position
  update(jeep, input, dt, now) {
    const { camera, orbit } = this;
    const tmpP = this._p, tmpF = this._f, want = this._want;
    const ch = jeep.chassis;
    tmpP.set(ch.interpolatedPosition.x, ch.interpolatedPosition.y, ch.interpolatedPosition.z);
    jeep.forwardDir(tmpF); tmpF.y = 0;
    if (tmpF.lengthSq() < 1e-4) tmpF.set(0, 0, -1);
    tmpF.normalize();
    const sp = Math.abs(jeep.speed), boostK = jeep.boosting ? 1 : 0;

    // mix of car heading and velocity, so it looks down the path when drifting
    let tx = tmpF.x, tz = tmpF.z;
    if (jeep.speed > 4) {
      const vx = ch.velocity.x, vz = ch.velocity.z, vl = Math.hypot(vx, vz);
      if (vl > 1) { tx = tmpF.x * 0.45 + (vx / vl) * 0.55; tz = tmpF.z * 0.45 + (vz / vl) * 0.55; }
    }
    const aT = Math.atan2(tx, tz);
    if (this.snapNext) this.head = aT;
    let dA = aT - this.head; dA = Math.atan2(Math.sin(dA), Math.cos(dA));
    this.head += dA * (1 - Math.exp(-3.2 * dt));  // lags a bit behind the car
    tmpF.set(Math.sin(this.head), 0, Math.cos(this.head));

    // C = look back
    const lookBack = input.lookBack ? Math.PI : 0;
    // recenters behind the car when the mouse is idle
    orbit.idle += dt;
    const recenterAfter = sp > 3 ? 1.2 : 4;
    if (orbit.idle > recenterAfter) {
      const r = 1 - Math.exp(-(sp > 3 ? 2.8 : 1.2) * dt);
      orbit.yaw -= orbit.yaw * r; orbit.pitch -= orbit.pitch * r;
    }
    const yaw = orbit.yaw + lookBack;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const back = (8.6 + Math.min(1, sp / 30) * 2.4 + boostK * 1.2) * orbit.zoom;  // pulls back at higher speed
    const height = (3.9 - Math.min(1, sp / 30) * 0.6 + orbit.pitch * 9) * orbit.zoom;
    const bx = -(tmpF.x * cy - tmpF.z * sy), bz = -(tmpF.x * sy + tmpF.z * cy);
    want.set(tmpP.x + bx * back, tmpP.y + height, tmpP.z + bz * back);
    const ground = heightAt(want.x, want.z) + 1.2;
    if (want.y < ground) want.y = ground;
    const lookAt = this._la.copy(tmpP).addScaledVector(tmpF, 5 * Math.max(0, cy)); lookAt.y += 1.1;
    if (this.snapNext) { this.pos.copy(want); this.look.copy(lookAt); this.snapNext = false; }
    this.pos.lerp(want, 1 - Math.exp(-9 * dt));
    this.look.lerp(lookAt, 1 - Math.exp(-10 * dt));
    camera.position.copy(this.pos);
    if (boostK) {  // shake while boosting
      const t = now * 60;
      camera.position.x += Math.sin(t * 1.7) * 0.035; camera.position.y += Math.cos(t * 2.3) * 0.035;
    }
    camera.lookAt(this.look);
    const fovT = 62 + Math.min(1, Math.abs(jeep.speed) / 30) * 8 + boostK * 10;
    camera.fov += (fovT - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
    return tmpP;
  }
}
