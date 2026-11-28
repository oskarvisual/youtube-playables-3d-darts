import * as THREE from 'three';
import {
  BOARD_RADIUS,
  BOARD_THICKNESS,
  createDartMesh,
  createDartboard,
  scoreDartHit
} from './dartboard.js';
import { sound } from './audio.js';
import {
  isAudioEnabled,
  loadProgress,
  notifyFirstFrameReady,
  notifyGameReady,
  onAudioEnabledChange,
  onPause,
  onResume,
  saveProgress,
  sendScore,
  showInterstitialIfAvailable
} from './ytPlayables.js';

const EYE_HEIGHT = 1.73;
const BASE_DISTANCE = 2.37;
const DISTANCE_STEP = 0.55;
const DARTS_PER_TURN = 5;
const GRAVITY = 9.81;

const canvas = document.getElementById('game-canvas');
const hudLevel = document.getElementById('hud-level');
const hudDistance = document.getElementById('hud-distance');
const hudPlayer = document.getElementById('hud-player');
const hudCpu = document.getElementById('hud-cpu');
const hudTotal = document.getElementById('hud-total');
const turnBanner = document.getElementById('turn-banner');
const dartsRack = document.getElementById('darts-rack');
const powerFill = document.getElementById('power-fill');
const aimReticle = document.getElementById('aim-reticle');
const calloutEl = document.getElementById('callout');
const btnMute = document.getElementById('btn-mute');

const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySubtitle = document.getElementById('overlay-subtitle');
const overlayStats = document.getElementById('overlay-stats');
const statLevel = document.getElementById('stat-level');
const statScore = document.getElementById('stat-score');
const statBest = document.getElementById('stat-best');
const btnAction = document.getElementById('btn-action');

// --- Three.js Scene Setup ---
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f131a);
scene.fog = new THREE.Fog(0x0f131a, 8, 55);

const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.05, 80);
camera.position.set(0, EYE_HEIGHT, 0);

// Lighting
scene.add(new THREE.AmbientLight(0xdbeafe, 0.6));
const spot = new THREE.SpotLight(0xfff4d6, 32, 60, Math.PI / 4, 0.45, 1.1);
spot.position.set(0.3, 3.4, -0.8);
spot.castShadow = true;
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0005;
scene.add(spot);

// Pub/Arena Room for depth perception
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 60),
  new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.9 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, -26);
floor.receiveShadow = true;
scene.add(floor);

const wallMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.95 });
const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 8), wallMat);
leftWall.rotation.y = Math.PI / 2;
leftWall.position.set(-2.4, 4, -26);
scene.add(leftWall);

const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 8), wallMat);
rightWall.rotation.y = -Math.PI / 2;
rightWall.position.set(2.4, 4, -26);
scene.add(rightWall);

// Dartboard group
const boardGroup = createDartboard();
boardGroup.position.set(0, EYE_HEIGHT, -BASE_DISTANCE);
scene.add(boardGroup);
spot.target = boardGroup;

// Player held dart (right side, amber/red)
const playerHandDart = createDartMesh(0xf59e0b, 0xef4444);
scene.add(playerHandDart);

// CPU held dart (left side, blue)
const cpuHandDart = createDartMesh(0x38bdf8, 0x0284c7);
cpuHandDart.visible = false;
scene.add(cpuHandDart);

// --- Game State ---
const state = {
  mode: 'menu', // 'menu' | 'playing' | 'level_clear' | 'gameover'
  turn: 'player', // 'player' | 'cpu'
  paused: false,
  level: 1,
  targetDistance: BASE_DISTANCE,
  playerScore: 0,
  cpuScore: 0,
  totalScore: 0,
  bestScore: 0,
  bestLevel: 1,
  dartsLeft: DARTS_PER_TURN,
  aimNdc: new THREE.Vector2(0, 0),
  pointerPx: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
  charging: false,
  chargeDir: 1,
  holdTime: 0,
  tremorOffset: new THREE.Vector2(0, 0),
  power: 0,
  flyingDart: null,
  stuckDarts: [],
  cpuDelay: 0,
  cpuTarget: new THREE.Vector3(0, EYE_HEIGHT, -BASE_DISTANCE),
  pendingPhase: null, // { action: 'start_cpu' | 'end_level', timer: number }
  calloutTimer: null
};

// --- Helpers ---
function calcDistance(level) {
  return BASE_DISTANCE + (level - 1) * DISTANCE_STEP;
}

function showCallout(text, color = '#f8fafc') {
  calloutEl.textContent = text;
  calloutEl.style.color = color;
  calloutEl.classList.add('show');
  clearTimeout(state.calloutTimer);
  state.calloutTimer = setTimeout(() => calloutEl.classList.remove('show'), 1100);
}

function updateHud() {
  hudLevel.textContent = String(state.level);
  hudDistance.textContent = `${state.targetDistance.toFixed(2)} m`;
  hudPlayer.textContent = String(state.playerScore);
  hudCpu.textContent = String(state.cpuScore);
  hudTotal.textContent = String(state.totalScore);
  powerFill.style.width = `${Math.round(state.power * 100)}%`;

  if (state.turn === 'cpu') {
    turnBanner.textContent = 'CPU TURN';
    turnBanner.classList.add('cpu');
  } else {
    turnBanner.textContent = 'YOUR TURN';
    turnBanner.classList.remove('cpu');
  }

  dartsRack.innerHTML = '';
  for (let i = 0; i < DARTS_PER_TURN; i++) {
    const pip = document.createElement('span');
    pip.className = `dart-pip${i >= state.dartsLeft ? ' used' : ''}`;
    dartsRack.appendChild(pip);
  }
}

function clearStuckDarts() {
  for (const d of state.stuckDarts) {
    boardGroup.remove(d);
  }
  state.stuckDarts = [];
}

function pickCpuTarget() {
  const boardFrontZ = boardGroup.position.z + BOARD_THICKNESS / 2;
  const spread = Math.max(0.055, 0.115 - (state.level - 1) * 0.008);
  const aimY = EYE_HEIGHT + (Math.random() < 0.5 ? 0.05 : 0.0) + (Math.random() - 0.5) * spread * 2;
  const aimX = (Math.random() - 0.5) * spread * 2;
  state.cpuTarget.set(aimX, aimY, boardFrontZ);
}

function startLevel(level) {
  state.level = level;
  state.targetDistance = calcDistance(level);
  state.playerScore = 0;
  state.cpuScore = 0;
  state.turn = 'player';
  state.dartsLeft = DARTS_PER_TURN;
  state.power = 0;
  state.holdTime = 0;
  state.charging = false;
  state.pendingPhase = null;
  state.flyingDart = null;
  clearStuckDarts();
  state.mode = 'playing';
  overlay.classList.remove('visible');
  aimReticle.classList.add('active');
  playerHandDart.visible = true;
  cpuHandDart.visible = false;
  updateHud();
}

function startNewGame() {
  sound.unlock();
  state.totalScore = 0;
  boardGroup.position.z = -BASE_DISTANCE;
  startLevel(1);
}

function showOverlay(mode) {
  state.mode = mode;
  aimReticle.classList.remove('active');
  playerHandDart.visible = false;
  cpuHandDart.visible = false;
  overlay.classList.add('visible');

  if (mode === 'level_clear') {
    overlayTitle.textContent = `Level ${state.level} Cleared!`;
    overlaySubtitle.textContent = `You ${state.playerScore} vs CPU ${state.cpuScore}. The dartboard moves back to ${calcDistance(state.level + 1).toFixed(2)} m!`;
    overlayStats.classList.add('hidden');
    btnAction.textContent = `Next Level (${state.level + 1})`;
  } else if (mode === 'gameover') {
    const tied = state.playerScore === state.cpuScore;
    overlayTitle.textContent = tied ? 'Draw — CPU Holds!' : 'CPU Wins!';
    overlaySubtitle.textContent = `Level ${state.level} (${state.targetDistance.toFixed(2)} m): You ${state.playerScore} vs CPU ${state.cpuScore}. You must beat the CPU to advance.`;
    statLevel.textContent = String(state.level);
    statScore.textContent = String(state.totalScore);
    statBest.textContent = String(state.bestScore);
    overlayStats.classList.remove('hidden');
    btnAction.textContent = 'Play Again';
  }
}

async function resolveLevelEnd() {
  if (state.playerScore > state.cpuScore) {
    sound.playLevelUp();
    if (state.totalScore > state.bestScore) state.bestScore = state.totalScore;
    if (state.level + 1 > state.bestLevel) state.bestLevel = state.level + 1;
    await saveProgress({ bestScore: state.bestScore, bestLevel: state.bestLevel });
    sendScore(state.totalScore);
    showOverlay('level_clear');
  } else {
    sound.playGameOver();
    if (state.totalScore > state.bestScore) state.bestScore = state.totalScore;
    await saveProgress({ bestScore: state.bestScore, bestLevel: state.bestLevel });
    sendScore(state.totalScore);
    showOverlay('gameover');
  }
}

function startCpuTurn() {
  state.turn = 'cpu';
  state.dartsLeft = DARTS_PER_TURN;
  playerHandDart.visible = false;
  cpuHandDart.visible = true;
  aimReticle.classList.remove('active');
  clearStuckDarts();
  pickCpuTarget();
  state.cpuDelay = 0.75;
  showCallout('CPU TURN', '#38bdf8');
  updateHud();
}

function launchDart(isCpu = false) {
  if (state.mode !== 'playing' || state.flyingDart || state.dartsLeft <= 0) return;

  state.dartsLeft -= 1;
  sound.playThrow();

  const boardFrontZ = boardGroup.position.z + BOARD_THICKNESS / 2;
  // Player throws from the right (+0.14), CPU throws from the left (-0.14)
  const startPos = new THREE.Vector3(isCpu ? -0.14 : 0.14, EYE_HEIGHT - 0.14, -0.35);

  let targetPoint;
  if (isCpu) {
    targetPoint = state.cpuTarget.clone();
  } else {
    const jitteredNdc = new THREE.Vector2(
      state.aimNdc.x + state.tremorOffset.x,
      state.aimNdc.y + state.tremorOffset.y
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(jitteredNdc, camera);
    const tCam = (boardFrontZ - raycaster.ray.origin.z) / raycaster.ray.direction.z;
    targetPoint = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, Math.max(0.5, tCam));
  }

  const powerVal = isCpu ? 0.85 : state.power;
  // Max speed 14.0 m/s -> physical max ballistic range (v^2 / g) = ~20 meters
  const speed = 7.5 + powerVal * 6.5;
  const tremorSpread = isCpu ? 0 : Math.max(0, state.holdTime - 0.5) * 0.035;

  let vx, vy, vz;
  if (isCpu) {
    const dx = targetPoint.x - startPos.x;
    const dy = targetPoint.y - startPos.y;
    const dz = targetPoint.z - startPos.z;
    const horizDist = Math.hypot(dx, dz);
    const flightTime = horizDist / speed;
    vy = (dy + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
    vx = dx / flightTime;
    vz = dz / flightTime;
  } else {
    const dir = targetPoint.clone().sub(startPos).normalize();
    vx = dir.x * speed + (Math.random() - 0.5) * (0.025 + tremorSpread);
    vy = dir.y * speed + (Math.random() - 0.5) * tremorSpread;
    vz = dir.z * speed;
  }

  const mesh = isCpu ? createDartMesh(0x38bdf8, 0x0284c7) : createDartMesh(0xf59e0b, 0xef4444);
  mesh.position.copy(startPos);
  scene.add(mesh);

  playerHandDart.visible = false;
  cpuHandDart.visible = false;
  state.flyingDart = {
    isCpu,
    mesh,
    pos: startPos.clone(),
    vel: new THREE.Vector3(vx, vy, vz),
    prevZ: startPos.z
  };
  state.power = 0;
  state.holdTime = 0;
  state.tremorOffset.set(0, 0);
  updateHud();
}

function onDartResolved(isCpu) {
  if (isCpu) {
    if (state.dartsLeft <= 0) {
      state.pendingPhase = { action: 'end_level', timer: 0.65 };
    } else {
      pickCpuTarget();
      cpuHandDart.visible = true;
      state.cpuDelay = 0.65;
    }
    return;
  }

  if (state.dartsLeft <= 0) {
    state.pendingPhase = { action: 'start_cpu', timer: 0.65 };
  } else {
    playerHandDart.visible = true;
  }
}

// --- Input Handlers ---
function updateAimFromEvent(e) {
  state.pointerPx.x = e.clientX;
  state.pointerPx.y = e.clientY;
  const x = (e.clientX / window.innerWidth) * 2 - 1;
  const y = -(e.clientY / window.innerHeight) * 2 + 1;
  state.aimNdc.set(THREE.MathUtils.clamp(x, -0.85, 0.85), THREE.MathUtils.clamp(y, -0.85, 0.96));
}

canvas.addEventListener('pointermove', (e) => {
  updateAimFromEvent(e);
});

canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing' || state.turn !== 'player' || state.flyingDart || state.paused || state.pendingPhase) return;
  sound.unlock();
  updateAimFromEvent(e);
  state.charging = true;
  state.chargeDir = 1;
  state.holdTime = 0;
  state.power = 0.25;
});

window.addEventListener('pointerup', () => {
  if (!state.charging) return;
  state.charging = false;
  launchDart(false);
});

btnAction.addEventListener('click', async () => {
  if (state.mode === 'menu') {
    startNewGame();
  } else if (state.mode === 'gameover') {
    btnAction.disabled = true;
    await showInterstitialIfAvailable(
      () => {
        state.paused = true;
      },
      () => {
        state.paused = false;
      }
    );
    btnAction.disabled = false;
    startNewGame();
  } else if (state.mode === 'level_clear') {
    startLevel(state.level + 1);
  }
});

btnMute.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
});

btnMute.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.unlock();
  const enabled = sound.toggleUserMute();
  btnMute.textContent = enabled ? '🔊' : '🔇';
  if (enabled) {
    sound.playClick();
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- YouTube Playables Integration ---
sound.setPlatformEnabled(isAudioEnabled());
btnMute.textContent = sound.enabled ? '🔊' : '🔇';

onAudioEnabledChange((enabled) => {
  sound.setPlatformEnabled(enabled);
  btnMute.textContent = sound.enabled ? '🔊' : '🔇';
});

onPause(() => {
  state.paused = true;
  state.charging = false;
});

onResume(() => {
  state.paused = false;
});

// --- Main Loop ---
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state.paused) return;

  // Smoothly move dartboard to target distance & allow upward camera pitch for long arcs
  const desiredZ = -state.targetDistance;
  boardGroup.position.z = THREE.MathUtils.lerp(boardGroup.position.z, desiredZ, 1 - Math.exp(-5 * dt));

  const targetPitch = state.mode === 'playing' && state.turn === 'player'
    ? Math.max(0, state.aimNdc.y - 0.35) * 0.55
    : 0;
  camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, targetPitch, 1 - Math.exp(-8 * dt));

  // Pending phase transitions (frame-loop driven, pause-safe)
  if (state.pendingPhase && state.mode === 'playing') {
    state.pendingPhase.timer -= dt;
    if (state.pendingPhase.timer <= 0) {
      const action = state.pendingPhase.action;
      state.pendingPhase = null;
      if (action === 'start_cpu') {
        startCpuTurn();
      } else if (action === 'end_level') {
        resolveLevelEnd();
      }
    }
  }

  // CPU turn countdown & left-hand blue dart animation
  if (state.mode === 'playing' && state.turn === 'cpu' && !state.flyingDart && !state.pendingPhase && state.dartsLeft > 0) {
    state.cpuDelay -= dt;
    const pullback = Math.max(0, 1 - state.cpuDelay / 0.75) * 0.08;
    cpuHandDart.position.set(-0.14, EYE_HEIGHT - 0.14, -0.35 + pullback);
    cpuHandDart.lookAt(state.cpuTarget);
    if (state.cpuDelay <= 0) {
      launchDart(true);
    }
  }

  // Charge power & progressive hand tremor while holding
  if (state.charging) {
    state.holdTime += dt;
    state.power += state.chargeDir * dt * 1.1;
    if (state.power >= 1) {
      state.power = 1;
      state.chargeDir = -1;
    } else if (state.power <= 0.2) {
      state.power = 0.2;
      state.chargeDir = 1;
    }
    powerFill.style.width = `${Math.round(state.power * 100)}%`;

    const tremorStrength = Math.min(0.055, Math.max(0, state.holdTime - 0.25) * 0.022);
    state.tremorOffset.set(
      (Math.sin(now * 0.032) + Math.cos(now * 0.051) * 0.6) * tremorStrength,
      (Math.cos(now * 0.038) + Math.sin(now * 0.047) * 0.6) * tremorStrength
    );
  } else {
    state.tremorOffset.lerp(new THREE.Vector2(0, 0), 1 - Math.exp(-14 * dt));
  }

  // Update reticle position including tremor
  const retX = state.pointerPx.x + state.tremorOffset.x * (window.innerWidth * 0.5);
  const retY = state.pointerPx.y - state.tremorOffset.y * (window.innerHeight * 0.5);
  aimReticle.style.left = `${retX}px`;
  aimReticle.style.top = `${retY}px`;

  // Player right-hand dart sway + tremor + pullback
  const swayX = Math.sin(now * 0.0022) * 0.006 + state.tremorOffset.x * 0.55;
  const swayY = Math.cos(now * 0.0031) * 0.005 + state.tremorOffset.y * 0.55;
  const pullback = state.charging ? state.power * 0.09 : 0;
  playerHandDart.position.set(
    0.14 + state.aimNdc.x * 0.08 + swayX,
    EYE_HEIGHT - 0.14 + state.aimNdc.y * 0.06 + swayY,
    -0.35 + pullback
  );
  playerHandDart.lookAt(
    (state.aimNdc.x + state.tremorOffset.x) * 0.6,
    EYE_HEIGHT + (state.aimNdc.y + state.tremorOffset.y) * 0.45,
    boardGroup.position.z
  );

  // Update flying dart
  if (state.flyingDart) {
    const fd = state.flyingDart;
    fd.prevZ = fd.pos.z;
    fd.vel.y -= GRAVITY * dt;
    fd.pos.addScaledVector(fd.vel, dt);
    fd.mesh.position.copy(fd.pos);

    const lookTarget = fd.pos.clone().add(fd.vel);
    fd.mesh.lookAt(lookTarget);

    const boardFrontZ = boardGroup.position.z + BOARD_THICKNESS / 2;
    if (fd.pos.z <= boardFrontZ) {
      const t = (boardFrontZ - fd.prevZ) / (fd.pos.z - fd.prevZ || -0.0001);
      const hitX = THREE.MathUtils.lerp(fd.pos.x - fd.vel.x * dt, fd.pos.x, t);
      const hitY = THREE.MathUtils.lerp(fd.pos.y - fd.vel.y * dt, fd.pos.y, t);
      const dx = hitX - boardGroup.position.x;
      const dy = hitY - boardGroup.position.y;
      const distFromCenter = Math.hypot(dx, dy);

      if (distFromCenter <= BOARD_RADIUS + 0.08) {
        scene.remove(fd.mesh);
        fd.mesh.position.set(dx, dy, BOARD_THICKNESS / 2 + 0.045);
        fd.mesh.rotation.set(0, Math.PI, 0);
        boardGroup.add(fd.mesh);
        state.stuckDarts.push(fd.mesh);

        const res = scoreDartHit(dx, dy);
        if (res.isMiss) {
          sound.playMiss(!fd.isCpu);
          showCallout(res.label, '#94a3b8');
        } else {
          sound.playHit(res.multiplier, res.isBull, !fd.isCpu);
          if (fd.isCpu) {
            state.cpuScore += res.points;
            showCallout(`CPU: ${res.label}`, '#38bdf8');
          } else {
            state.playerScore += res.points;
            state.totalScore += res.points;
            showCallout(res.label, res.isBull || res.multiplier === 3 ? '#fbbf24' : '#22c55e');
          }
        }
      } else {
        scene.remove(fd.mesh);
        sound.playMiss(!fd.isCpu);
        showCallout(fd.isCpu ? 'CPU MISSED!' : 'MISS!', '#ef4444');
      }

      state.flyingDart = null;
      updateHud();
      onDartResolved(fd.isCpu);
    } else if (fd.pos.y < 0.05 || fd.pos.z < boardGroup.position.z - 2) {
      scene.remove(fd.mesh);
      state.flyingDart = null;
      sound.playMiss(!fd.isCpu);
      showCallout(fd.isCpu ? 'CPU MISSED!' : 'MISS!', '#ef4444');
      updateHud();
      onDartResolved(fd.isCpu);
    }
  }

  renderer.render(scene, camera);
  notifyFirstFrameReady();
}

// Init
loadProgress().then((prog) => {
  state.bestScore = prog.bestScore ?? 0;
  state.bestLevel = prog.bestLevel ?? 1;
  updateHud();
  requestAnimationFrame(animate);
  notifyGameReady();
});
