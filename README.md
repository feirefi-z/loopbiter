# LOOPBITER

An original arcade game for phone and desktop browsers. You are a small, hungry comet-serpent. Fly a loop around your enemies, bite your own tail, and everything inside joins the tail as a working gun.

**Play: https://feirefi-z.github.io/loopbiter/**

<img src="docs/screenshot.png" alt="LOOPBITER in play: a serpent with captured creatures on its tail circling a formation" width="320">

A long tail means bigger loops, more guns and a bigger Snap. It is also a bigger target. Grow, or cash in?

## Controls

| | Steer | Snap | Pause | Mute |
|---|---|---|---|---|
| Phone | Drag anywhere | Second finger, or the Snap button | Pause mark at the top | Settings |
| Keyboard | WASD or arrows | Space | P | M |
| Gamepad | Left stick | A | Start | Settings |

- Bite your own tail to close a loop. Small creatures inside are captured; large ones are hurt; enemy shots become points.
- A hit on the tail cuts off everything behind it. Shoot the drifting rocks apart and fly through the small pieces, or loop them, to get segments back.
- Snap needs 8 segments. It detonates all but 4 and banks `segments x segments x 10`.
- Three acts of four waves and a boss. The playfield is flat, then rolls into a cylinder, then closes into a torus.
- Winning unlocks Endless. Daily gives everyone the same waves for the day.

Installable and playable offline. No accounts, ads, analytics or tracking.

## Development

```sh
npm install
npm run dev      # local server
npm test         # simulation and projection tests
npm run build    # type-check and production build into dist/
npm run icons    # regenerate the app icons
```

In the dev server only: `]` and `[` skip between stages, `F` fills the tail, `B` toggles an autopilot.

Vite, strict TypeScript and Vitest, with no runtime dependencies. The simulation in `src/game` never touches the DOM; every balance number is in `src/tuning.ts`. Pushing to `main` tests, builds and deploys to GitHub Pages.
