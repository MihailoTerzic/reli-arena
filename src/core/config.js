// Zajednicka podesavanja igre (jedinice: metri, sekunde)
import { IS_TOUCH as TOUCH } from './device.js';

export const CFG = {
  arena: 180,            // pola stranice arene
  cell: 1.6,             // razmak tacaka terena (vizuelni mesh i fizicki heightfield)
  gravity: -20,          // jaca od realne (-9.82) zbog "arkadnog" osecaja
  fixedStep: 1 / 60,
  solverIterations: 10,
  maxSubSteps: 10,
  shadows: !TOUCH,       // na telefonu senke i visoka rezolucija se gase zbog brzine
  pixelRatioCap: TOUCH ? 1.25 : 1.5,
  showStartScreen: true, // START GAME ekran posle ucitavanja (false = igra krece odmah)
};
