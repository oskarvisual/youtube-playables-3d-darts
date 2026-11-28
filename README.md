# 🎯 3D Darts vs CPU — YouTube Playables Edition

A fast, lightweight **first-person 3D darts game** built from the ground up with **Three.js**, **Vite**, and the official **YouTube Playables SDK (`ytgame`)**. Step up to the oche, steady your hand, beat the CPU, and watch the dartboard move farther away with every level!

![3D Darts vs CPU Gameplay](docs/screenshot.png)

---

## ✨ Key Features

- **First-Person 3D Gameplay:** Regulation-proportioned dartboard rendered procedurally in high resolution (`CanvasTexture`), complete with 3D darts, wooden backboard, and dynamic spotlighting.
- **Skill-Based Ballistics & Hand Tremor:** Aim with mouse or touch, press and hold to charge throw power—but don't hold too long, or your hand starts shaking!
- **Player vs CPU Duel:** Throw 5 darts from the right side, then watch the CPU step up on the **left side** with its **blue darts**. Beat the CPU's score to advance!
- **Progressive Distance Levels:** Starts at the official `2.37 m` oche and moves `+0.55 m` farther back every level, forcing you to compensate for gravity drop and perspective.
- **100% Procedural Web Audio:** Zero external `.mp3`/`.wav` assets—features synthesized throw whoosh, sisal board thud, crowd **applause** on Doubles/Triples/Bullseyes/wins, and a crowd **"Ooohhh"** when you miss.
- **YouTube Playables Ready (`< 500 KB` total bundle):**
  - Loads `<script src="https://www.youtube.com/game_api/v1"></script>` first in `<head>` with safe local no-op fallbacks.
  - Implements `firstFrameReady()`, `gameReady()`, `onPause()`, `onResume()`, `isAudioEnabled()`, `onAudioEnabledChange()`, `saveData()`, `loadData()`, and `sendScore()`.
  - **Smart Interstitial Ads:** Automatically triggers `ytgame.ads.requestInterstitialAd()` when clicking **Play Again** after a loss—**only** when running inside YouTube Playables with ads enabled (silent no-op locally).
  - Zero external CDN/network calls at runtime; builds to a single `< 500 KB` `dist/` folder ready to zip for the Playables Developer Portal.

---

## 🎮 How to Play

1. **Aim:** Move your mouse or finger to position the reticle on the dartboard.
2. **Charge & Steady:** Press and hold to charge **POWER**. Release near the sweet spot before hand tremor kicks in!
3. **Win the Level:** Score higher than the CPU (`YOU > CPU`) across 5 darts to unlock the next distance.

---

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Run locally with hot reload
npm run dev

# Build production bundle for YouTube Playables (outputs to dist/)
npm run build
```

### Packaging for YouTube Playables
1. Run `npm run build`.
2. Zip the **contents** of `dist/` so `index.html` is at the root of the `.zip` archive.
3. Upload to the **YouTube Playables Developer Portal** and validate with the **Playables Test Suite**.

---

## 🛠️ Tech Stack

- **3D Engine:** [Three.js](https://threejs.org/)
- **Bundler:** [Vite](https://vite.dev/) (`base: './'`)
- **Platform SDK:** [YouTube Playables SDK (`ytgame`)](https://developers.google.com/youtube/gaming/playables)
- **Audio:** Native Web Audio API (procedural synthesis)
