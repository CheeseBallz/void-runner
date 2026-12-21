<div align="center">

<img src="assets/banner.svg" alt="VOID RUNNER — an endless neon dodger" width="100%" />

### [▶ Play VOID RUNNER in your browser](https://cheeseballz.github.io/void-runner/)

[![License: MIT](https://img.shields.io/badge/license-MIT-00f0ff?style=flat-square)](LICENSE)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-ff2d95?style=flat-square)
![Canvas 2D](https://img.shields.io/badge/rendered%20with-Canvas%202D-7a5cff?style=flat-square)

</div>

A fast, juicy synthwave endless-dodger that runs entirely in the browser. Fly a neon ship through a collapsing asteroid field, vacuum up energy orbs to build your combo multiplier, and grab powerups to stay alive a little longer.

No frameworks. No build step. No dependencies. Just one `<canvas>`, a stylesheet, and a single JavaScript file.

![VOID RUNNER gameplay screenshot](assets/screenshot.png)

## Features

- **Endless survival** — asteroids get faster and spawn more often the longer you last.
- **Combo multiplier** — chain energy orbs within 4 seconds to push your score up to ×5.
- **Powerups** — a cyan **shield** that absorbs one hit, and a magenta **slow-mo** that bends time for 5 seconds.
- **Juice** — thrust particles, pickup bursts, explosions, screen shake, hit flash, a parallax starfield, and neon glow everywhere.
- **Procedural audio** — every sound effect is synthesized live with the Web Audio API. No audio files.
- **Touch ready** — drag anywhere to fly, tap to launch and retry.
- **Persistent stats** — best score, runs, orbs collected, and mute preference live in `localStorage`.

## Controls

| Action | Keyboard | Touch / Mouse |
| --- | --- | --- |
| Fly | Arrow keys / `WASD` | Drag anywhere on the canvas |
| Pause / resume | `P` or `Esc` | Tap while paused to resume |
| Mute / unmute | `M` | — |
| Launch / retry | `Enter` or `Space` | Tap |

The game pauses automatically when the tab loses focus.

## Play locally

No install needed — just open `index.html` in any modern browser.

If you prefer a local server:

```bash
# Python 3
python -m http.server 8000

# or Node
npx serve .
```

Then visit `http://localhost:8000`.

## How it works

Everything lives in `game.js` inside a single IIFE, split into small systems:

| Section | Responsibility |
| --- | --- |
| Canvas sizing | DPR-aware backing store; all drawing happens in a fixed 960×600 logical space |
| Game clock | Fixed 1/60 s update step with an accumulator and clamped delta to survive tab switches |
| Input | Keyboard set, pointer drag with a grab offset, pause on blur / hidden tab |
| Player | Acceleration + drag flight model, velocity-based tilt, engine flame |
| Asteroids | Random jagged polygons, difficulty-scaled speed and spawn rate, circle collisions |
| Orbs & combo | Wobbling pickups, 4-second combo window, score multiplier up to ×5 |
| Powerups | Shield and slow-mo drops; slow-mo scales world time, not the player |
| Particles | Lightweight additive pool for thrust, pickups, shields, and explosions |
| Starfield | Three parallax layers plus two cached nebula gradients |
| Audio | Tiny Web Audio synth (`tone`, `noiseBurst`) and named `sfx` helpers |
| Juice | Screen shake and hit flash driven by exponential decay |
| Persistence | `localStorage` stats wrapped in defensive `try/catch` for private mode |
| State machine | `menu → playing ⇄ paused → gameover`, with canvas-drawn overlays |

## Deploy

Pushing to `main` triggers the GitHub Actions workflow in `.github/workflows/deploy.yml`, which publishes the repository root to GitHub Pages.

## Roadmap

- [x] Core loop, scoring, and combos
- [x] Powerups, particles, screen shake
- [x] Procedural sound and persistent stats
- [x] Touch controls and responsive layout
- [x] Automated GitHub Pages deploy
- [ ] Daily challenge seed
- [ ] Ship skins unlocked by high scores

## License

MIT — see [LICENSE](LICENSE).
