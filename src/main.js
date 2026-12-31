import * as THREE from 'three';
import {
  CELL_SIZE,
  MAZE_THEMES,
  buildMazeScene,
  generateMazeGrid,
  gridToWorld,
  pickOpenStartYaw,
  pickRandomStartCell,
  resolveMazeCollision,
  worldToGrid,
} from './maze.js';
import { spawnMazeEnemies } from './enemies.js';
import { sfx } from './audio.js';
import { TouchController } from './touch.js';
import { CustomBoxPreview } from './preview.js';

// DOM refs
const container = document.getElementById('game-container');
const hud = document.getElementById('hud');
const hpBar = document.getElementById('hp-bar');
const hpText = document.getElementById('hp-text');
const heavyBar = document.getElementById('heavy-bar');
const chargeBox = document.getElementById('charge-box');
const chargeBar = document.getElementById('charge-bar');
const chargeText = document.getElementById('charge-text');
const stageNumEl = document.getElementById('stage-num');
const themeNameEl = document.getElementById('theme-name');
const killsCountEl = document.getElementById('kills-count');
const comboBadge = document.getElementById('combo-badge');
const comboCountEl = document.getElementById('combo-count');
const hitmark = document.getElementById('hitmark');
const damageVignette = document.getElementById('damage-vignette');
const punchFlash = document.getElementById('punch-flash');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');

const overlayStart = document.getElementById('overlay-start');
const overlayPause = document.getElementById('overlay-pause');
const overlayWin = document.getElementById('overlay-win');
const overlayLose = document.getElementById('overlay-lose');
const overlayCustom = document.getElementById('overlay-custom');
const winStats = document.getElementById('win-stats');
const loseStats = document.getElementById('lose-stats');

// Three.js core
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1017);
scene.fog = new THREE.FogExp2(0x0d1017, 0.032);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
scene.add(camera);

const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.55);
scene.add(ambientLight);

// Player flashlight / headlamp so cardboard dents always pop
const playerLight = new THREE.PointLight(0xfff7ed, 10, 14, 1.6);
camera.add(playerLight);

// First-person 3D Fists attached to camera
const fistsGroup = new THREE.Group();
camera.add(fistsGroup);

function createFist(side = 1) {
  const pivot = new THREE.Group();
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.32,
    metalness: 0.08,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.28,
    metalness: 0.06,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.4,
  });
  const armMat = new THREE.MeshStandardMaterial({
    color: 0xd99b66,
    roughness: 0.75,
  });

  // Main padded boxing glove body (rounded)
  const mainGlove = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), leatherMat);
  mainGlove.scale.set(1.02, 0.95, 1.25);

  // Front knuckle impact cushion
  const knucklePad = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), padMat);
  knucklePad.scale.set(1.08, 0.88, 0.72);
  knucklePad.position.set(0, 0.01, -0.09);

  // Tucked thumb on the inner side
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), leatherMat);
  thumb.scale.set(0.85, 0.95, 1.45);
  thumb.position.set(-side * 0.095, -0.02, -0.03);
  thumb.rotation.y = side * 0.25;

  // White Velcro wrist cuff + gold trim
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.13, 14), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = 0.16;

  const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.081, 0.081, 0.028, 14), trimMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.z = 0.11;

  // Forearm
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.34, 12), armMat);
  forearm.rotation.x = Math.PI / 2;
  forearm.position.z = 0.36;

  pivot.add(mainGlove, knucklePad, thumb, cuff, trim, forearm);
  pivot.position.set(side * 0.34, -0.28, -0.45);
  pivot.rotation.y = -side * 0.12;
  return pivot;
}

const leftFist = createFist(-1);
const rightFist = createFist(1);
fistsGroup.add(leftFist, rightFist);

// Game state
let state = 'start'; // 'start' | 'playing' | 'paused' | 'win' | 'lose'
let stage = 1;
let grid = [];
let explored = [];
let mazeObj = null;
let enemies = [];
let particles = [];

const player = {
  pos: new THREE.Vector3(),
  velY: 0,
  onGround: true,
  yaw: 0,
  pitch: 0,
  hp: 100,
  maxHp: 100,
  radius: 0.48,
  kills: 0,
  combo: 0,
  comboTimer: 0,
  chargeHits: 0,
  chargeMax: 20,
  chargeReady: false,
  stageTime: 0,
  heavyCooldown: 0,
  heavyMaxCooldown: 2.2,
  punchCooldown: 0,
  nextHand: 1, // 1 = right, -1 = left
  leftPunchAnim: 0,
  rightPunchAnim: 0,
  heavyPunchAnim: 0,
  isGuarding: false,
  guardAnim: 0,
  dodgeVel: new THREE.Vector3(),
  dodgeCooldown: 0,
  invulnTimer: 0,
  cameraRoll: 0,
  shakeTime: 0,
  shakeIntensity: 0,
};

const keys = {};
const raycaster = new THREE.Raycaster();

function clearStageObjects() {
  if (mazeObj) {
    scene.remove(mazeObj.group);
    mazeObj = null;
  }
  for (const e of enemies) {
    scene.remove(e.group);
  }
  enemies = [];
  for (const p of particles) {
    scene.remove(p.mesh);
  }
  particles = [];
}

function loadStage(stageIndex) {
  clearStageObjects();
  stage = stageIndex;
  stageNumEl.textContent = String(stage);

  const mazeSize = Math.min(21, 11 + (stage - 1) * 2);
  grid = generateMazeGrid(mazeSize);
  explored = Array.from({ length: mazeSize }, () => Array(mazeSize).fill(false));

  const theme = MAZE_THEMES[Math.floor(Math.random() * MAZE_THEMES.length)];
  if (themeNameEl) themeNameEl.textContent = theme.name;
  const startCell = pickRandomStartCell(grid);

  mazeObj = buildMazeScene(scene, grid, theme, startCell);
  const onlyCustom = document.getElementById('chk-only-custom')?.checked;
  enemies = spawnMazeEnemies(grid, stage, scene, mazeObj.exitCell, startCell, {
    boxes: customBoxes,
    onlyCustom,
  });

  const startPos = gridToWorld(startCell.gx, startCell.gy);
  player.pos.set(startPos.x, 1.65, startPos.z);
  player.velY = 0;
  player.onGround = true;
  player.yaw = pickOpenStartYaw(grid, startCell);
  player.pitch = 0;
  player.hp = player.maxHp;
  player.combo = 0;
  player.comboTimer = 0;
  player.stageTime = 0;
  player.heavyCooldown = 0;

  if (stage === 1) {
    player.kills = 0;
  }
  updateHUD();
}

function spawnCardboardScraps(pos, count = 12, heavy = false) {
  const colors = [0xc49a6c, 0xa87c4f, 0xe6c88a, 0x8d653e];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: colors[i % colors.length],
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const w = 0.1 + Math.random() * 0.18;
    const h = 0.08 + Math.random() * 0.16;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.copy(pos);
    scene.add(mesh);

    const speed = (heavy ? 7.5 : 4.5) * (0.5 + Math.random());
    const angle = Math.random() * Math.PI * 2;
    particles.push({
      mesh,
      vel: new THREE.Vector3(
        Math.cos(angle) * speed,
        2.5 + Math.random() * 4.5,
        Math.sin(angle) * speed
      ),
      rotVel: new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      ),
      life: 1.6 + Math.random() * 0.8,
    });
  }
}

function triggerHitmark() {
  hitmark.classList.add('active');
  setTimeout(() => hitmark.classList.remove('active'), 110);
}

function showCombatToast(text, color = '#0ea5e9') {
  const toast = document.getElementById('dodge-toast');
  if (!toast) return;
  toast.textContent = text;
  toast.style.background = color;
  toast.classList.add('active');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('active'), 550);
}

function doPunch(isHeavy = false) {
  if (state !== 'playing' || player.isGuarding) return;
  if (isHeavy) {
    if (player.heavyCooldown > 0) return;
    player.heavyCooldown = player.heavyMaxCooldown;
    player.heavyPunchAnim = 1.0; // Right heavy punch
    player.punchCooldown = 0.38;
  } else {
    if (player.punchCooldown > 0) return;
    player.punchCooldown = 0.22;
    player.leftPunchAnim = 1.0; // Left jab
  }

  sfx.playWhoosh(isHeavy);

  // Raycast from center of screen
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const reach = isHeavy ? 3.2 : 2.65;
  const hitMeshes = [];
  for (const e of enemies) {
    if (!e.dead) hitMeshes.push(...e.hitMeshes);
  }

  const hits = raycaster.intersectObjects(hitMeshes, false);
  if (hits.length > 0 && hits[0].distance <= reach) {
    const hit = hits[0];
    const enemy = hit.object.userData.enemy;
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);

    const usedCharged = player.chargeReady;
    const baseDmg = isHeavy ? 42 : 18;
    const dmg = usedCharged ? baseDmg * 3 : baseDmg;
    const forceHeavyEffect = isHeavy || usedCharged;

    const { killed, blocked, guardBroken } = enemy.takeDamage(
      dmg,
      hit.point,
      forward,
      forceHeavyEffect
    );

    if (usedCharged) {
      player.chargeHits = 0;
      player.chargeReady = false;
    }

    if (blocked) {
      sfx.playBlock();
      spawnCardboardScraps(hit.point, 3, false);
      showCombatToast('🛡️ 敵人防禦中！用右鍵重拳破防', 'rgba(245, 158, 11, 0.92)');
    } else {
      sfx.playCardboardHit(forceHeavyEffect);
      spawnCardboardScraps(hit.point, usedCharged ? 28 : isHeavy ? 18 : 8, forceHeavyEffect);
      triggerHitmark();

      if (usedCharged) {
        showCombatToast('🔥 集氣爆擊 3 倍傷害!!', 'rgba(220, 38, 38, 0.96)');
      } else {
        if (guardBroken) {
          showCombatToast('💥 破防！GUARD BREAK!', 'rgba(239, 68, 68, 0.95)');
        }
        if (player.chargeHits < player.chargeMax) {
          player.chargeHits += 1;
          if (player.chargeHits >= player.chargeMax) {
            player.chargeReady = true;
            showCombatToast('⚡ 集氣已滿！下一拳 3 倍傷害！', 'rgba(234, 179, 8, 0.95)');
          }
        }
      }

      player.combo += 1;
      player.comboTimer = 2.6;
      player.shakeTime = forceHeavyEffect ? 0.2 : 0.08;
      player.shakeIntensity = usedCharged ? 0.14 : isHeavy ? 0.09 : 0.035;

      if (forceHeavyEffect) {
        punchFlash.style.opacity = '1';
        setTimeout(() => (punchFlash.style.opacity = '0'), 100);
      }
    }

    if (killed) {
      sfx.playBoxBreak();
      player.kills += 1;
      const center = enemy.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      spawnCardboardScraps(center, 32, true);
      scene.remove(enemy.group);
    }
    updateHUD();
  }
}

function updateHUD() {
  const hpPct = Math.max(0, (player.hp / player.maxHp) * 100);
  hpBar.style.width = `${hpPct}%`;
  hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;

  const heavyReadyPct = Math.max(
    0,
    Math.min(100, (1 - player.heavyCooldown / player.heavyMaxCooldown) * 100)
  );
  heavyBar.style.width = `${heavyReadyPct}%`;

  const chargePct = (player.chargeHits / player.chargeMax) * 100;
  if (chargeBar) chargeBar.style.width = `${chargePct}%`;
  if (chargeText) {
    chargeText.textContent = player.chargeReady
      ? '🔥 MAX! 下一拳 3 倍傷害'
      : `${player.chargeHits} / ${player.chargeMax}`;
  }
  if (chargeBox) {
    chargeBox.classList.toggle('charge-ready', player.chargeReady);
  }

  killsCountEl.textContent = String(player.kills);

  if (player.combo >= 2) {
    comboBadge.classList.remove('hidden');
    comboCountEl.textContent = String(player.combo);
  } else {
    comboBadge.classList.add('hidden');
  }
}

function drawMinimap() {
  const size = grid.length;
  if (!size) return;
  const w = minimapCanvas.width;
  const cellPx = w / size;

  minimapCtx.clearRect(0, 0, w, w);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!explored[y][x]) {
        minimapCtx.fillStyle = '#090d14';
      } else if (grid[y][x] === 1) {
        minimapCtx.fillStyle = '#475569';
      } else {
        minimapCtx.fillStyle = '#1e293b';
      }
      minimapCtx.fillRect(x * cellPx, y * cellPx, cellPx + 0.5, cellPx + 0.5);
    }
  }

  // Exit beacon (always visible as a faint green pulse so player has a goal)
  if (mazeObj) {
    const ex = (mazeObj.exitCell.gx + 0.5) * cellPx;
    const ey = (mazeObj.exitCell.gy + 0.5) * cellPx;
    minimapCtx.fillStyle = '#22c55e';
    minimapCtx.beginPath();
    minimapCtx.arc(ex, ey, cellPx * 0.42, 0, Math.PI * 2);
    minimapCtx.fill();
  }

  // Nearby enemies
  for (const e of enemies) {
    if (e.dead) continue;
    const eg = worldToGrid(e.group.position.x, e.group.position.z);
    if (explored[eg.gy]?.[eg.gx]) {
      minimapCtx.fillStyle = '#f97316';
      minimapCtx.beginPath();
      minimapCtx.arc(
        (e.group.position.x / CELL_SIZE + 0.5) * cellPx,
        (e.group.position.z / CELL_SIZE + 0.5) * cellPx,
        cellPx * 0.28,
        0,
        Math.PI * 2
      );
      minimapCtx.fill();
    }
  }

  // Player dot
  const px = (player.pos.x / CELL_SIZE + 0.5) * cellPx;
  const py = (player.pos.z / CELL_SIZE + 0.5) * cellPx;
  minimapCtx.fillStyle = '#38bdf8';
  minimapCtx.beginPath();
  minimapCtx.arc(px, py, cellPx * 0.35, 0, Math.PI * 2);
  minimapCtx.fill();
}

function revealAroundPlayer() {
  const { gx, gy } = worldToGrid(player.pos.x, player.pos.z);
  const size = grid.length;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx >= 0 && nx < size && ny >= 0 && ny < size) {
        explored[ny][nx] = true;
      }
    }
  }
}

function showOverlay(target) {
  overlayStart.classList.add('hidden');
  overlayPause.classList.add('hidden');
  overlayWin.classList.add('hidden');
  overlayLose.classList.add('hidden');
  overlayCustom.classList.add('hidden');
  if (target) target.classList.remove('hidden');
}

// Custom Cardboard Box Creator state & UI
let customBoxes = [];
try {
  const saved = localStorage.getItem('cardboard_custom_boxes');
  if (saved) customBoxes = JSON.parse(saved);
} catch {
  customBoxes = [];
}

let pendingHeadPhoto = null;
let pendingBodyPhoto = null;
let editingCustomIndex = -1;

const btnSaveCustom = document.getElementById('btn-save-custom');
const btnCancelEdit = document.getElementById('btn-cancel-edit');

function resetCustomEditing() {
  editingCustomIndex = -1;
  if (btnSaveCustom) btnSaveCustom.textContent = '＋ 新增這隻紙箱人';
  if (btnCancelEdit) btnCancelEdit.classList.add('hidden');
}

function loadCustomSpecToForm(box) {
  const setSlider = (rngId, valId, value) => {
    const rng = document.getElementById(rngId);
    const val = document.getElementById(valId);
    if (rng) rng.value = String(value);
    if (val) val.textContent = String(value);
  };

  setSlider('rng-hw', 'val-hw', box.headSize?.[0] ?? 0.68);
  setSlider('rng-hh', 'val-hh', box.headSize?.[1] ?? 0.64);
  setSlider('rng-tw', 'val-tw', box.torsoSize?.[0] ?? 0.95);
  setSlider('rng-th', 'val-th', box.torsoSize?.[1] ?? 1.05);
  setSlider('rng-td', 'val-td', box.torsoSize?.[2] ?? 0.72);
  setSlider('rng-arm', 'val-arm', box.armLen ?? 0.75);
  setSlider('rng-leg', 'val-leg', box.legLen ?? 0.55);

  const headBrand = box.headSkin?.brand || 'kraft';
  const bodyBrand = box.bodySkin?.brand || 'kraft';
  const selHead = document.getElementById('sel-head-brand');
  const selBody = document.getElementById('sel-body-brand');
  const selSpeed = document.getElementById('sel-punch-speed');
  if (selHead) selHead.value = headBrand;
  if (selBody) selBody.value = bodyBrand;
  if (selSpeed) selSpeed.value = box.punchSpeed || 'normal';

  pendingHeadPhoto = box.headSkin?.photoDataUrl || null;
  pendingBodyPhoto = box.bodySkin?.photoDataUrl || null;

  const inpHead = document.getElementById('inp-head-photo');
  const lblHead = document.getElementById('lbl-head-photo');
  if (inpHead) inpHead.classList.toggle('hidden', headBrand !== 'photo');
  if (lblHead) lblHead.textContent = headBrand === 'photo' && pendingHeadPhoto ? '✓ 已載入照片' : '';

  const inpBody = document.getElementById('inp-body-photo');
  const lblBody = document.getElementById('lbl-body-photo');
  if (inpBody) inpBody.classList.toggle('hidden', bodyBrand !== 'photo');
  if (lblBody) lblBody.textContent = bodyBrand === 'photo' && pendingBodyPhoto ? '✓ 已載入照片' : '';

  refreshPreview();
}

function saveCustomBoxes() {
  try {
    localStorage.setItem('cardboard_custom_boxes', JSON.stringify(customBoxes));
  } catch {
    // Ignore storage quota errors
  }
}

function renderCustomList() {
  const countEl = document.getElementById('custom-count');
  const listEl = document.getElementById('custom-box-list');
  if (countEl) countEl.textContent = String(customBoxes.length);
  if (!listEl) return;
  listEl.innerHTML = '';
  const brandLabels = {
    kraft: '牛皮',
    pchome: 'PChome',
    momo: 'momo',
    coupang: 'Coupang',
    photo: '照片',
  };
  customBoxes.forEach((box, idx) => {
    const row = document.createElement('div');
    row.className = idx === editingCustomIndex ? 'custom-item editing' : 'custom-item';
    const hName = brandLabels[box.headSkin.brand] || '牛皮';
    const bName = brandLabels[box.bodySkin.brand] || '牛皮';
    row.innerHTML = `<span>#${idx + 1} 頭:${hName} / 身:${bName} (${box.punchSpeed})</span>`;

    const btns = document.createElement('div');
    btns.className = 'custom-item-btns';

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn-edit-box';
    edit.textContent = '修改';
    edit.onclick = () => {
      editingCustomIndex = idx;
      loadCustomSpecToForm(box);
      if (btnSaveCustom) btnSaveCustom.textContent = `💾 儲存修改 (#${idx + 1})`;
      if (btnCancelEdit) btnCancelEdit.classList.remove('hidden');
      renderCustomList();
    };

    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '刪除';
    del.onclick = () => {
      customBoxes.splice(idx, 1);
      if (editingCustomIndex === idx) {
        resetCustomEditing();
      } else if (editingCustomIndex > idx) {
        editingCustomIndex--;
      }
      saveCustomBoxes();
      renderCustomList();
    };

    btns.append(edit, del);
    row.appendChild(btns);
    listEl.appendChild(row);
  });
}
renderCustomList();

function bindPhotoUpload(selectId, inputId, labelId, onLoaded) {
  const sel = document.getElementById(selectId);
  const inp = document.getElementById(inputId);
  const lbl = document.getElementById(labelId);
  if (!sel || !inp) return;

  sel.addEventListener('change', () => {
    if (sel.value === 'photo') {
      inp.classList.remove('hidden');
      inp.click();
    } else {
      inp.classList.add('hidden');
      if (lbl) lbl.textContent = '';
    }
  });

  inp.addEventListener('change', () => {
    const file = inp.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        c.getContext('2d').drawImage(img, 0, 0, 256, 256);
        const dataUrl = c.toDataURL('image/jpeg', 0.82);
        onLoaded(dataUrl);
        if (lbl) lbl.textContent = '✓ 已載入照片';
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const previewCanvas = document.getElementById('custom-preview-canvas');
const boxPreview = previewCanvas ? new CustomBoxPreview(previewCanvas) : null;

function readCurrentCustomSpec() {
  const hw = parseFloat(document.getElementById('rng-hw').value);
  const hh = parseFloat(document.getElementById('rng-hh').value);
  const tw = parseFloat(document.getElementById('rng-tw').value);
  const th = parseFloat(document.getElementById('rng-th').value);
  const td = parseFloat(document.getElementById('rng-td').value);
  const armLen = parseFloat(document.getElementById('rng-arm').value);
  const legLen = parseFloat(document.getElementById('rng-leg').value);
  const headBrand = document.getElementById('sel-head-brand').value;
  const bodyBrand = document.getElementById('sel-body-brand').value;
  const punchSpeed = document.getElementById('sel-punch-speed').value;

  return {
    headSize: [hw, hh, hw],
    torsoSize: [tw, th, td],
    armLen,
    legLen,
    punchSpeed,
    hp: Math.round(45 + tw * th * 28),
    headSkin: { brand: headBrand, photoDataUrl: headBrand === 'photo' ? pendingHeadPhoto : null },
    bodySkin: { brand: bodyBrand, photoDataUrl: bodyBrand === 'photo' ? pendingBodyPhoto : null },
  };
}

function refreshPreview() {
  if (boxPreview && !overlayCustom.classList.contains('hidden')) {
    boxPreview.updateSpec(readCurrentCustomSpec());
  }
}

bindPhotoUpload('sel-head-brand', 'inp-head-photo', 'lbl-head-photo', (url) => {
  pendingHeadPhoto = url;
  refreshPreview();
});
bindPhotoUpload('sel-body-brand', 'inp-body-photo', 'lbl-body-photo', (url) => {
  pendingBodyPhoto = url;
  refreshPreview();
});

document.getElementById('sel-head-brand')?.addEventListener('change', refreshPreview);
document.getElementById('sel-body-brand')?.addEventListener('change', refreshPreview);
document.getElementById('sel-punch-speed')?.addEventListener('change', refreshPreview);

[
  ['rng-hw', 'val-hw'],
  ['rng-hh', 'val-hh'],
  ['rng-tw', 'val-tw'],
  ['rng-th', 'val-th'],
  ['rng-td', 'val-td'],
  ['rng-arm', 'val-arm'],
  ['rng-leg', 'val-leg'],
].forEach(([rngId, valId]) => {
  const rng = document.getElementById(rngId);
  const val = document.getElementById(valId);
  if (rng && val) {
    rng.addEventListener('input', () => {
      val.textContent = rng.value;
      refreshPreview();
    });
  }
});

document.getElementById('btn-open-custom')?.addEventListener('click', () => {
  showOverlay(overlayCustom);
  if (boxPreview) {
    boxPreview.updateSpec(readCurrentCustomSpec());
    boxPreview.start();
  }
});

document.getElementById('btn-close-custom')?.addEventListener('click', () => {
  if (boxPreview) boxPreview.stop();
  resetCustomEditing();
  renderCustomList();
  showOverlay(overlayStart);
});

btnCancelEdit?.addEventListener('click', () => {
  resetCustomEditing();
  renderCustomList();
});

btnSaveCustom?.addEventListener('click', () => {
  const spec = readCurrentCustomSpec();
  if (editingCustomIndex >= 0 && editingCustomIndex < customBoxes.length) {
    customBoxes[editingCustomIndex] = spec;
    resetCustomEditing();
  } else {
    customBoxes.push(spec);
  }
  saveCustomBoxes();
  renderCustomList();
});

let isTouchDevice =
  window.matchMedia?.('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0;

window.addEventListener(
  'touchstart',
  () => {
    isTouchDevice = true;
    if (state === 'playing') touchController.setVisible(true);
  },
  { passive: true }
);

const touchController = new TouchController({
  onPunch: (heavy) => doPunch(heavy),
  onDodge: (dir) => doDodge(dir),
  onJump: () => {
    if (state === 'playing' && player.onGround) {
      player.velY = 6.2;
      player.onGround = false;
    }
  },
  onLook: (dx, dy) => {
    if (state !== 'playing') return;
    const sens = 0.0042;
    player.yaw -= dx * sens;
    player.pitch -= dy * sens;
    player.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, player.pitch));
  },
  onPause: () => {
    if (state === 'playing') {
      state = 'paused';
      touchController.setVisible(false);
      showOverlay(overlayPause);
    }
  },
});

const chkFullscreen = document.getElementById('chk-fullscreen');

function requestFullscreenSafe() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (req) {
    try {
      const res = req.call(el);
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Ignore browsers that restrict fullscreen
    }
  }
}

function startPlay() {
  sfx.init();
  if (chkFullscreen?.checked && !document.fullscreenElement && !document.webkitFullscreenElement) {
    requestFullscreenSafe();
  }
  showOverlay(null);
  hud.classList.remove('hidden');
  state = 'playing';
  if (isTouchDevice) {
    touchController.setVisible(true);
  } else {
    touchController.setVisible(false);
    renderer.domElement.requestPointerLock();
  }
}

// Event Listeners
document.getElementById('btn-start').addEventListener('click', () => {
  loadStage(1);
  startPlay();
});

document.getElementById('btn-resume').addEventListener('click', () => {
  startPlay();
});

document.getElementById('btn-restart-pause').addEventListener('click', () => {
  loadStage(stage);
  startPlay();
});

document.getElementById('btn-next-stage').addEventListener('click', () => {
  loadStage(stage + 1);
  startPlay();
});

document.getElementById('btn-retry').addEventListener('click', () => {
  loadStage(1);
  startPlay();
});

document.addEventListener('pointerlockchange', () => {
  if (isTouchDevice) return;
  const locked = document.pointerLockElement === renderer.domElement;
  if (!locked && state === 'playing') {
    state = 'paused';
    showOverlay(overlayPause);
  }
});

document.addEventListener('mousemove', (e) => {
  if (state !== 'playing' || isTouchDevice) return;
  const sens = 0.0022;
  player.yaw -= e.movementX * sens;
  player.pitch -= e.movementY * sens;
  player.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, player.pitch));
});

document.addEventListener('mousedown', (e) => {
  if (state !== 'playing' || isTouchDevice) return;
  if (e.button === 0) doPunch(false);
  else if (e.button === 2) doPunch(true);
});

document.addEventListener('contextmenu', (e) => e.preventDefault());

function doDodge(dirSign) {
  if (state !== 'playing' || player.dodgeCooldown > 0) return;
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  player.dodgeVel.copy(right).multiplyScalar(dirSign * 16.5);
  player.dodgeCooldown = 0.65;
  player.invulnTimer = 0.3;
  player.cameraRoll = -dirSign * 0.11;
  sfx.playDodge();
}

let lastTapKey = '';
let lastTapTime = 0;

window.addEventListener('keydown', (e) => {
  const wasDown = keys[e.code];
  keys[e.code] = true;
  if (state !== 'playing') return;

  if (e.code === 'KeyQ' && !wasDown) {
    doDodge(-1);
  } else if (e.code === 'KeyE' && !wasDown) {
    doDodge(1);
  } else if (e.code === 'KeyR' && !wasDown) {
    doPunch(true);
  } else if ((e.code === 'KeyA' || e.code === 'KeyD') && !wasDown) {
    const now = performance.now();
    if (lastTapKey === e.code && now - lastTapTime < 260) {
      doDodge(e.code === 'KeyA' ? -1 : 1);
      lastTapKey = '';
    } else {
      lastTapKey = e.code;
      lastTapTime = now;
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Main Loop
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state === 'playing') {
    player.stageTime += dt;

    // Cooldowns
    if (player.punchCooldown > 0) player.punchCooldown -= dt;
    if (player.heavyCooldown > 0) player.heavyCooldown -= dt;
    if (player.dodgeCooldown > 0) player.dodgeCooldown -= dt;
    if (player.invulnTimer > 0) player.invulnTimer -= dt;
    if (player.comboTimer > 0) {
      player.comboTimer -= dt;
      if (player.comboTimer <= 0) player.combo = 0;
    }

    // Movement
    const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const moveDir = new THREE.Vector3();

    if (keys['KeyW'] || keys['ArrowUp']) moveDir.add(forward);
    if (keys['KeyS'] || keys['ArrowDown']) moveDir.sub(forward);
    if (keys['KeyD'] || keys['ArrowRight']) moveDir.add(right);
    if (keys['KeyA'] || keys['ArrowLeft']) moveDir.sub(right);

    if (Math.abs(touchController.moveY) > 0.05) {
      moveDir.addScaledVector(forward, touchController.moveY);
    }
    if (Math.abs(touchController.moveX) > 0.05) {
      moveDir.addScaledVector(right, touchController.moveX);
    }

    const isMoving = moveDir.lengthSq() > 0;
    if (isMoving && moveDir.lengthSq() > 1) moveDir.normalize();

    // Mobile/touch mode: turn toward joystick direction and keep view level ahead
    if (isTouchDevice && touchController.lookTouchId === null) {
      if (touchController.moveY >= -0.15 && Math.abs(touchController.moveX) > 0.12) {
        player.yaw -= touchController.moveX * dt * 2.6;
      }
      if (isMoving) {
        player.pitch = THREE.MathUtils.lerp(player.pitch, 0, dt * 4);
      }
    }

    player.isGuarding = (Boolean(keys['KeyF']) || touchController.isGuarding) && player.punchCooldown <= 0;
    player.guardAnim = THREE.MathUtils.lerp(player.guardAnim, player.isGuarding ? 1 : 0, dt * 14);
    touchController.setHeavyCooldown(player.heavyCooldown > 0);

    const speed = player.isGuarding
      ? 3.1
      : keys['ShiftLeft'] || keys['ShiftRight'] || touchController.isSprinting
        ? 8.2
        : 5.4;
    player.pos.addScaledVector(moveDir, speed * dt);

    // Side-step dodge velocity
    if (player.dodgeVel.lengthSq() > 0.05) {
      player.pos.addScaledVector(player.dodgeVel, dt);
      player.dodgeVel.multiplyScalar(Math.pow(0.0005, dt));
    }
    player.cameraRoll = THREE.MathUtils.lerp(player.cameraRoll, 0, dt * 11);

    // Jump
    if (keys['Space'] && player.onGround) {
      player.velY = 6.2;
      player.onGround = false;
    }
    player.velY -= 18 * dt;
    player.pos.y += player.velY * dt;
    if (player.pos.y <= 1.65) {
      player.pos.y = 1.65;
      player.velY = 0;
      player.onGround = true;
    }

    resolveMazeCollision(player.pos, player.radius, grid);
    revealAroundPlayer();

    // Camera transform + screen shake
    camera.position.copy(player.pos);
    if (player.shakeTime > 0) {
      player.shakeTime -= dt;
      camera.position.x += (Math.random() - 0.5) * player.shakeIntensity;
      camera.position.y += (Math.random() - 0.5) * player.shakeIntensity;
    }
    camera.rotation.order = 'YXZ';
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    camera.rotation.z = player.cameraRoll;

    // Animate 3D Fists (Left Jab, Right Heavy Punch, or Double-Hand Guard)
    const bob = isMoving ? Math.sin(now * 0.012) * 0.035 : Math.sin(now * 0.003) * 0.008;
    player.leftPunchAnim = Math.max(0, player.leftPunchAnim - dt * 5.2);
    player.heavyPunchAnim = Math.max(0, player.heavyPunchAnim - dt * 3.2);

    const lThrust = Math.sin(player.leftPunchAnim * Math.PI) * 0.58;
    const hThrust = Math.sin(player.heavyPunchAnim * Math.PI) * 0.78;
    const g = player.guardAnim;

    leftFist.position.set(
      THREE.MathUtils.lerp(-0.34, -0.15, g),
      THREE.MathUtils.lerp(-0.28 + bob, -0.13, g),
      THREE.MathUtils.lerp(-0.45 - lThrust, -0.46, g)
    );
    leftFist.rotation.y = THREE.MathUtils.lerp(0.12, -0.35, g);
    leftFist.rotation.z = THREE.MathUtils.lerp(0, -0.22, g);

    rightFist.position.set(
      THREE.MathUtils.lerp(0.34 - hThrust * 0.16, 0.15, g),
      THREE.MathUtils.lerp(-0.28 - bob, -0.13, g),
      THREE.MathUtils.lerp(-0.45 - hThrust, -0.46, g)
    );
    rightFist.rotation.y = THREE.MathUtils.lerp(-0.12, 0.35, g);
    rightFist.rotation.z = THREE.MathUtils.lerp(0, 0.22, g);

    // Update enemies
    for (const e of enemies) {
      e.update(dt, player.pos, grid, (dmg) => {
        if (player.invulnTimer > 0) {
          showCombatToast('⚡ 完美閃避 DODGE!', 'rgba(14, 165, 233, 0.92)');
          return;
        }
        if (player.isGuarding) {
          const chip = Math.max(1, Math.round(dmg * 0.15));
          player.hp = Math.max(0, player.hp - chip);
          player.shakeTime = 0.08;
          player.shakeIntensity = 0.04;
          sfx.playBlock();
          showCombatToast('🛡️ 格擋成功 BLOCK!', 'rgba(34, 197, 94, 0.92)');
          return;
        }
        player.hp = Math.max(0, player.hp - dmg);
        player.shakeTime = 0.2;
        player.shakeIntensity = 0.12;
        sfx.playPlayerHurt();
        damageVignette.style.opacity = '1';
        setTimeout(() => (damageVignette.style.opacity = '0'), 180);

        if (player.hp <= 0) {
          state = 'lose';
          document.exitPointerLock();
          loseStats.textContent = `到達關卡：${stage} | 擊破紙箱人：${player.kills}`;
          showOverlay(overlayLose);
        }
      });
    }

    // Update cardboard scrap particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.05) {
        p.mesh.position.y = 0.05;
        p.vel.y *= -0.3;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      p.life -= dt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        particles.splice(i, 1);
      }
    }

    // Exit portal animation & win check
    if (mazeObj) {
      mazeObj.exitRing.rotation.y += dt * 1.8;
      mazeObj.exitRing.rotation.x = Math.sin(now * 0.002) * 0.3;
      const dx = player.pos.x - mazeObj.exitPos.x;
      const dz = player.pos.z - mazeObj.exitPos.z;
      if (dx * dx + dz * dz < 1.8 * 1.8) {
        state = 'win';
        sfx.playWin();
        document.exitPointerLock();
        winStats.textContent = `擊破紙箱人：${player.kills} | 耗時：${player.stageTime.toFixed(1)} 秒`;
        showOverlay(overlayWin);
      }
    }

    updateHUD();
    drawMinimap();
  }

  renderer.render(scene, camera);
}

loadStage(1);
requestAnimationFrame(animate);
