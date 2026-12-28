# Rally Arena

A small 3D off-road game that runs in the browser. You drive a jeep around a big arena with ramps, a river, a swamp lake and a mountain, and smash everything you can (crates, barrels, cones, rock walls). Built with Three.js for graphics and cannon-es for physics.

## Controls

**Keyboard**
- W A S D or arrows: drive
- Space: handbrake
- Shift: boost
- Mouse: look around (click the game first, Esc releases the cursor)
- F: flip the car back onto its wheels
- R: reset the car to the start
- C: look back
- M: sound on/off
- Esc: pause

**Phone** (hold it in landscape)
- Stick on the left: throttle, brake and steering
- Right side: boost, handbrake and FLIP
- Top: reset car and menu
- Drag a finger on the free part of the screen to look around

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173. The terminal also prints a network link you can open on a phone on the same wifi.

`npm run build` creates a static `dist/` folder that can be hosted anywhere (Vercel, Netlify, GitHub Pages).
