// Fizicki svet (cannon-es): materijali, kontakti, broadphase
import * as CANNON from 'cannon-es';
import { CFG } from './config.js';

export function createPhysics() {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, CFG.gravity, 0) });
  world.allowSleep = true;
  world.solver.iterations = CFG.solverIterations;
  world.solver.tolerance = 0.001;
  world.defaultContactMaterial.friction = 0.4;
  // SAP: najbrzi izbor za ovu scenu (GridBroadphase se ruši jer Heightfield ima beskonacan AABB)
  world.broadphase = new CANNON.SAPBroadphase(world);

  const mats = {
    ground: new CANNON.Material('ground'),
    prop: new CANNON.Material('prop'),
    car: new CANNON.Material('car'),
  };
  const contact = (a, b, friction, restitution) =>
    world.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction, restitution }));
  contact(mats.ground, mats.prop, 0.6, 0.15);
  contact(mats.prop, mats.prop, 0.45, 0.1);
  contact(mats.car, mats.prop, 0.25, 0.1);
  contact(mats.car, mats.ground, 0.2, 0.05);

  return { world, mats };
}
