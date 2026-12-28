// settings (meters, seconds)
import { IS_TOUCH as TOUCH } from './device.js';

export const CFG = {
  arena: 180,  // half of the arena side
  cell: 1.6,  // terrain grid spacing
  gravity: -20,  // stronger than real, feels more arcade
  fixedStep: 1 / 60,
  solverIterations: 10,
  maxSubSteps: 10,
  shadows: !TOUCH,  // no shadows on phones, for speed
  pixelRatioCap: TOUCH ? 1.25 : 1.5,
  showStartScreen: true,  // false = skip the start screen
};
