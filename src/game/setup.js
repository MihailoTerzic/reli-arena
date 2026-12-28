// Sastavlja svet igre: teren, drveće, jezero, predmeti, zidovi od sanduka, džip i poeni
import { createTerrain } from '../world/terrain.js';
import { Props, createTrees } from '../world/props.js';
import { createSwamp } from '../world/swamp.js';
import { Structures } from '../world/rocks.js';
import { Jeep } from './vehicle.js';
import { Score } from './score.js';

export const SPAWN = { x: 0, z: 2 };

export function createGame({ scene, world, mats, assets, jeepScene, sound }) {
  const terrain = createTerrain(scene, world, mats.ground);
  createTrees(scene, world, assets, mats);
  createSwamp(scene);
  const props = new Props(scene, world, assets, mats);
  const structures = new Structures(scene, world, assets, mats);
  const score = new Score(props, structures, (kind) => sound.smash(kind));
  const jeep = new Jeep(scene, world, jeepScene, mats);

  jeep.chassis.addEventListener('collide', (e) => {
    sound.impact(e.body.kind || (e.body.mass === 0 ? 'rock' : 'other'), Math.abs(e.contact.getImpactVelocityAlongNormal()));
  });

  // da se sve slegne pre prvog frejma
  jeep.reset(SPAWN.x, SPAWN.z, 0);
  for (let i = 0; i < 120; i++) world.step(1 / 60);
  jeep.calibrate();
  jeep.reset(SPAWN.x, SPAWN.z, 0);
  for (let i = 0; i < 60; i++) world.step(1 / 60);
  world.lastCallTime = undefined;

  const resetCar = () => jeep.reset(SPAWN.x, SPAWN.z, 0);
  const resetAll = () => {
    props.reset();
    structures.reset();
    score.reset();
    resetCar();
  };

  return { terrain, props, structures, score, jeep, resetCar, resetAll };
}
