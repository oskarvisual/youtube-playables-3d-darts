---
name: youtube-playables-3d-darts
description: >-
  Use this skill when creating, structuring, or packaging a 3D first-person darts
  web game for YouTube Playables using Three.js, Vite, and the ytgame SDK.
---

# YouTube Playables 3D First-Person Darts

Build lightweight, zero-external-network 3D first-person darts games that comply with the YouTube Playables SDK (`ytgame`) and bundle constraints.

## 1. YouTube Playables SDK (`ytgame`) Requirements

### Script Loading
In `index.html`, load the SDK in `<head>` **before** any game scripts:
```html
<script src="https://www.youtube.com/game_api/v1"></script>
```
When running locally outside YouTube, `ytgame` acts as a safe no-op. Always guard calls via a small wrapper (`src/ytPlayables.js`):
- Check `globalThis.ytgame?.IN_PLAYABLES_ENV`.
- Call `ytgame.game.firstFrameReady()` right after the first WebGL frame renders.
- Call `ytgame.game.gameReady()` once the scene, board, and input handlers are interactive.
- Subscribe to `ytgame.system.onPause(cb)` and `ytgame.system.onResume(cb)` to pause/resume the `requestAnimationFrame` loop and mute/unmute audio. **Do not rely on `document.hidden`** alone.
- Check `ytgame.system.isAudioEnabled()` at startup and listen to `ytgame.system.onAudioEnabledChange(cb)`.
- Persist high score / unlocked level with `ytgame.game.saveData(jsonString)` and `ytgame.game.loadData()` (with `localStorage` fallback when running locally outside YouTube), keeping payloads well under **3 MiB**.
- Report scores via `ytgame.engagement.sendScore({ value })`.

### Bundle, CSP & Performance Rules
- **Initial load (until `gameReady()`):** `< 30 MiB` (`< 15 MiB` recommended), `< 5 s` load time.
- **Total ZIP size:** `< 250 MiB`, with `index.html` at the **root** of the ZIP (`base: './'` in `vite.config.js`).
- **Single file limit:** `< 30 MiB` (`< 512 KiB` recommended).
- **Zero external requests:** Bundle all JS, CSS, fonts, textures, and audio locally. Never fetch from public CDNs at runtime.
- **CSP Nonces:** If dynamically creating `<script>` tags, copy the `nonce` attribute from an existing script tag.

## 2. 3D First-Person Darts Architecture

### Procedural Assets (Tiny Bundle)
Keep the bundle well under 1 MiB by generating textures, geometry, and sound effects procedurally:
1. **Dartboard (`CanvasTexture` + `CylinderGeometry`):**
   - Draw the 20 standard radial sectors in clockwise order starting at top (`20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5`).
   - Draw double ring, triple ring, outer bull (25), inner bull (50), wire dividers, and number ring.
   - Add subtle 3D rim/cabinet backing and a wall/spotlight backdrop.
2. **3D Dart Mesh:**
   - Combine `ConeGeometry`/`CylinderGeometry` for the needle tip, barrel, shaft, and crossed plane/box fins for the flights.
3. **Procedural Audio (`AudioContext`):**
   - Synthesize board thud, metallic wire clink, bullseye chime, and level-clear fanfare on user gesture, gated by `isAudioEnabled`.

### First-Person Camera & Throwing Physics
- **Camera:** `PerspectiveCamera` at eye height (`y ≈ 1.73 m`, `z = 0`), looking toward the dartboard at `(0, 1.73, -distance)`.
- **Aim & Throw Input (Desktop + Mobile):**
  - Pointer down/move aims the reticle/dart with subtle hand sway; dragging down or holding/releasing (or flicking) sets throw velocity and upward arc angle.
  - Show a crisp, minimal HUD: current level, distance in meters, darts remaining, level score / target score, and total score.
- **Ballistic Trajectory:**
  - Integrate `velocity.y -= gravity * dt` and `position += velocity * dt`.
  - Orient the dart mesh along its velocity vector (`lookAt(position + velocity)`).
  - Detect crossing `z <= boardFrontZ`: interpolate exact `(x, y)` impact point on the board plane.
- **Polar Scoring:**
  - Convert `(dx, dy)` from board center to `(r, angle)` and map to exact sector + ring multiplier (`x1`, `x2`, `x3`, `25`, `50`, or `0` if outside double ring).

### Progressive Distance Levels
- Start Level 1 at regulation distance (`2.37 m`).
- Each time the player reaches the level's target score within their allotted darts (e.g., 3 or 5 darts), advance to the next level and move the board farther back (e.g., `+0.6 m` per level) with a smooth camera/board transition.
- Higher levels require compensating for gravity drop and smaller apparent target size.

## 3. Verification Checklist
1. `npm run build` succeeds with `base: './'` and `dist/index.html` at root.
2. Total `dist/` size is `< 15 MiB` and has zero external CDN `<script>`/`<link>`/`fetch` calls (except `https://www.youtube.com/game_api/v1`).
3. Game runs locally without errors (`ytgame` fallback works), pauses/mutes cleanly, and advances levels as the board moves farther away.
