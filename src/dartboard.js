import * as THREE from 'three';

export const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

export const BOARD_RADIUS = 0.225;
export const DOUBLE_OUTER_R = 0.170;
export const DOUBLE_INNER_R = 0.162;
export const TRIPLE_OUTER_R = 0.107;
export const TRIPLE_INNER_R = 0.099;
export const OUTER_BULL_R = 0.0159;
export const INNER_BULL_R = 0.00635;
export const BOARD_THICKNESS = 0.04;

function drawDartboardTexture() {
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const pxPerMeter = (size / 2) / BOARD_RADIUS;
  const r = (m) => m * pxPerMeter;

  // Outer black surround
  ctx.fillStyle = '#14161a';
  ctx.beginPath();
  ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
  ctx.fill();

  const sectorAngle = (Math.PI * 2) / 20;

  for (let i = 0; i < 20; i++) {
    const start = -Math.PI / 2 - sectorAngle / 2 + i * sectorAngle;
    const end = start + sectorAngle;
    const even = i % 2 === 0;

    // Main single bed
    ctx.fillStyle = even ? '#181a1f' : '#efe3c8';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r(DOUBLE_OUTER_R), start, end);
    ctx.closePath();
    ctx.fill();

    // Double ring
    ctx.fillStyle = even ? '#d62828' : '#1b8a4b';
    ctx.beginPath();
    ctx.arc(cx, cy, r(DOUBLE_OUTER_R), start, end);
    ctx.arc(cx, cy, r(DOUBLE_INNER_R), end, start, true);
    ctx.closePath();
    ctx.fill();

    // Triple ring
    ctx.beginPath();
    ctx.arc(cx, cy, r(TRIPLE_OUTER_R), start, end);
    ctx.arc(cx, cy, r(TRIPLE_INNER_R), end, start, true);
    ctx.closePath();
    ctx.fill();
  }

  // Outer & Inner Bull
  ctx.fillStyle = '#1b8a4b';
  ctx.beginPath();
  ctx.arc(cx, cy, r(OUTER_BULL_R), 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d62828';
  ctx.beginPath();
  ctx.arc(cx, cy, r(INNER_BULL_R), 0, Math.PI * 2);
  ctx.fill();

  // Metallic wire rings & dividers
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.2;
  for (const ringR of [DOUBLE_OUTER_R, DOUBLE_INNER_R, TRIPLE_OUTER_R, TRIPLE_INNER_R, OUTER_BULL_R, INNER_BULL_R]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r(ringR), 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < 20; i++) {
    const ang = -Math.PI / 2 - sectorAngle / 2 + i * sectorAngle;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r(OUTER_BULL_R), cy + Math.sin(ang) * r(OUTER_BULL_R));
    ctx.lineTo(cx + Math.cos(ang) * r(DOUBLE_OUTER_R), cy + Math.sin(ang) * r(DOUBLE_OUTER_R));
    ctx.stroke();
  }

  // Numbers ring
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numR = r((BOARD_RADIUS + DOUBLE_OUTER_R) / 2);

  for (let i = 0; i < 20; i++) {
    const ang = -Math.PI / 2 + i * sectorAngle;
    const nx = cx + Math.cos(ang) * numR;
    const ny = cy + Math.sin(ang) * numR;
    ctx.fillText(String(SECTORS[i]), nx, ny);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createDartboard() {
  const group = new THREE.Group();

  // Wooden backboard
  const backboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.68, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.75, metalness: 0.05 })
  );
  backboard.position.z = -BOARD_THICKNESS / 2 - 0.015;
  backboard.receiveShadow = true;
  group.add(backboard);

  // Dartboard cylinder
  const boardTex = drawDartboardTexture();
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.8 });
  const faceMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.65, metalness: 0.05 });

  const boardMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(BOARD_RADIUS, BOARD_RADIUS, BOARD_THICKNESS, 64),
    [sideMat, faceMat, sideMat]
  );
  boardMesh.rotation.x = Math.PI / 2;
  boardMesh.rotation.z = 0;
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  group.add(boardMesh);

  return group;
}

/**
 * Creates a 3D dart oriented with its needle tip pointing along +Z
 * so Object3D.lookAt(target) aims the tip directly at target.
 */
export function createDartMesh(accentColor = 0xf59e0b, flightColor = 0xef4444) {
  const dart = new THREE.Group();

  // Needle tip pointing toward +Z
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.0016, 0.032, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 })
  );
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.068;
  dart.add(tip);

  // Tungsten/brass barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0036, 0.0044, 0.052, 16),
    new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.75, roughness: 0.25 })
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.026;
  dart.add(barrel);

  // Shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032, 0.0024, 0.045, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -0.022;
  dart.add(shaft);

  // 4-fin flights at the back (-Z)
  const flightMat = new THREE.MeshStandardMaterial({
    color: flightColor,
    roughness: 0.4,
    side: THREE.DoubleSide
  });
  const finGeo = new THREE.PlaneGeometry(0.032, 0.038);

  const fin1 = new THREE.Mesh(finGeo, flightMat);
  fin1.rotation.y = Math.PI / 2;
  fin1.position.z = -0.052;
  dart.add(fin1);

  const fin2 = new THREE.Mesh(finGeo, flightMat);
  fin2.rotation.x = Math.PI / 2;
  fin2.position.z = -0.052;
  dart.add(fin2);

  return dart;
}

export function scoreDartHit(dx, dy) {
  const dist = Math.hypot(dx, dy);

  if (dist <= INNER_BULL_R) {
    return { points: 50, label: 'BULLSEYE! +50', multiplier: 2, isBull: true, isMiss: false };
  }
  if (dist <= OUTER_BULL_R) {
    return { points: 25, label: 'BULL +25', multiplier: 1, isBull: true, isMiss: false };
  }
  if (dist > DOUBLE_OUTER_R) {
    return { points: 0, label: 'OUT (0)', multiplier: 0, isBull: false, isMiss: true };
  }

  // Angle clockwise from top (+Y)
  let angle = Math.atan2(dx, dy);
  if (angle < 0) angle += Math.PI * 2;
  const sectorSize = (Math.PI * 2) / 20;
  const index = Math.floor((angle + sectorSize / 2) / sectorSize) % 20;
  const base = SECTORS[index];

  if (dist >= DOUBLE_INNER_R && dist <= DOUBLE_OUTER_R) {
    return { points: base * 2, label: `DOUBLE ${base}! +${base * 2}`, multiplier: 2, isBull: false, isMiss: false };
  }
  if (dist >= TRIPLE_INNER_R && dist <= TRIPLE_OUTER_R) {
    return { points: base * 3, label: `TRIPLE ${base}! +${base * 3}`, multiplier: 3, isBull: false, isMiss: false };
  }

  return { points: base, label: `+${base}`, multiplier: 1, isBull: false, isMiss: false };
}
