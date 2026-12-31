import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createMazeWallTexture(themeId = 'warehouse') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');

  if (themeId === 'lab') {
    // Clean white/cyan bio-lab panels
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 128) {
        ctx.strokeRect(x + 2, y + 2, 124, 60);
      }
    }
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(0, 118, 256, 12);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 232, 256, 24);
  } else if (themeId === 'factory') {
    // Rusty riveted steel panels
    ctx.fillStyle = '#573b2c';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(180,83,9,0.18)' : 'rgba(30,20,15,0.22)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 6, 4);
    }
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 250, 250);
    // Rivets
    ctx.fillStyle = '#a8a29e';
    for (let r = 18; r < 256; r += 36) {
      ctx.beginPath();
      ctx.arc(r, 18, 4, 0, Math.PI * 2);
      ctx.arc(r, 238, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (themeId === 'neon') {
    // Cyber neon dark obsidian wall
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 248);
    // Glowing neon strips
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(0, 36, 256, 8);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(0, 208, 256, 8);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.fillRect(118, 44, 20, 164);
  } else if (themeId === 'dungeon') {
    // Ancient stone brick & timber
    ctx.fillStyle = '#44403c';
    ctx.fillRect(0, 0, 256, 256);
    const brickH = 32;
    const brickW = 64;
    for (let row = 0; row < 8; row++) {
      const offset = (row % 2) * (brickW / 2);
      for (let col = -1; col < 5; col++) {
        const shade = 55 + ((row * 7 + col * 13) % 25);
        ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 8})`;
        ctx.fillRect(col * brickW + offset + 2, row * brickH + 2, brickW - 4, brickH - 4);
      }
    }
    // Timber beam
    ctx.fillStyle = '#3b2314';
    ctx.fillRect(0, 224, 256, 32);
  } else {
    // Default: cardboard warehouse
    ctx.fillStyle = '#4b433b';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(x, 0, 4, 256);
    }
    ctx.strokeStyle = '#2c2621';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 224, 256, 24);
    ctx.fillStyle = '#1e1b18';
    for (let i = -32; i < 288; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 224);
      ctx.lineTo(i + 12, 224);
      ctx.lineTo(i + 24, 248);
      ctx.lineTo(i + 12, 248);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFloorTexture(themeId = 'warehouse') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');

  const floorColors = {
    warehouse: { bg: '#272a30', line: 'rgba(255, 255, 255, 0.06)' },
    lab: { bg: '#334155', line: 'rgba(34, 211, 238, 0.16)' },
    factory: { bg: '#29221e', line: 'rgba(245, 158, 11, 0.1)' },
    neon: { bg: '#090d16', line: 'rgba(236, 72, 153, 0.28)' },
    dungeon: { bg: '#292524', line: 'rgba(0, 0, 0, 0.35)' },
  };
  const pal = floorColors[themeId] || floorColors.warehouse;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle speckle noise
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Tile grid
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawDamageOverlay(ctx, damageStage) {
  if (damageStage >= 1) {
    ctx.strokeStyle = 'rgba(40, 22, 10, 0.75)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const sx = 30 + (i * 37) % 190;
      const sy = 50 + (i * 53) % 160;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 28, sy + 18);
      ctx.lineTo(sx + 10, sy + 36);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(45, 25, 12, 0.35)';
    ctx.beginPath();
    ctx.arc(128, 130, 32, 0, Math.PI * 2);
    ctx.fill();
  }

  if (damageStage >= 2) {
    const holes = [
      { x: 82, y: 120, r: 24 },
      { x: 175, y: 155, r: 28 },
      { x: 125, y: 72, r: 18 },
    ];
    for (const h of holes) {
      ctx.fillStyle = '#e2c29b';
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 2; a += 0.45) {
        const rad = h.r + (Math.sin(a * 5) + 1) * 5;
        const px = h.x + Math.cos(a) * rad;
        const py = h.y + Math.sin(a) * rad;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#24170e';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#6b4728';
      ctx.lineWidth = 2;
      for (let y = h.y - h.r * 0.6; y <= h.y + h.r * 0.6; y += 5) {
        ctx.beginPath();
        ctx.moveTo(h.x - h.r * 0.5, y);
        ctx.lineTo(h.x + h.r * 0.5, y);
        ctx.stroke();
      }
    }
  }
}

function drawBrandArtwork(ctx, brand) {
  if (brand === 'pchome') {
    // PChome 24h style: kraft/white box with blue & red 24h badge
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 18, 256, 30);
    ctx.fillRect(16, 86, 224, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('PChome', 26, 134);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(162, 96, 68, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('24h', 170, 131);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('24小時到貨', 82, 186);
  } else if (brand === 'momo') {
    // momo shopping style: signature hot-pink box with white momo text
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#db2777';
    ctx.fillRect(0, 20, 256, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('momo', 46, 138);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 152, 46, 0.25, Math.PI - 0.25);
    ctx.stroke();
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('購物網', 104, 212);
  } else if (brand === 'coupang') {
    // Coupang rocket delivery style: kraft box + rainbow coupang lettering
    ctx.fillStyle = '#c89b6e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#e6c88a';
    ctx.fillRect(0, 20, 256, 24);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(18, 92, 220, 62);
    const letters = [
      { ch: 'cou', color: '#78350f', x: 28 },
      { ch: 'p', color: '#ef4444', x: 108 },
      { ch: 'a', color: '#f59e0b', x: 136 },
      { ch: 'n', color: '#22c55e', x: 164 },
      { ch: 'g', color: '#0ea5e9', x: 194 },
    ];
    ctx.font = 'bold 34px sans-serif';
    for (const l of letters) {
      ctx.fillStyle = l.color;
      ctx.fillText(l.ch, l.x, 135);
    }
    ctx.fillStyle = '#0ea5e9';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('🚀 火箭速配', 78, 182);
  }
}

/**
 * Creates a procedural cardboard texture with optional brand, uploaded photo, and damage stage.
 * damageStage: 0 = intact, 1 = dented/creased, 2 = torn & heavily damaged
 */
export function createCardboardTexture({
  baseColor = '#c49a6c',
  tapeColor = '#e6c88a',
  accentColor = '#2b2118',
  label = 'FRAGILE',
  hazardStripes = false,
  brand = null,
  photoDataUrl = null,
  damageStage = 0,
} = {}) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  if (brand === 'photo' && photoDataUrl) {
    ctx.fillStyle = '#c49a6c';
    ctx.fillRect(0, 0, 256, 256);
    drawDamageOverlay(ctx, damageStage);
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, 256, 256);
      // Subtle cardboard tape border
      ctx.fillStyle = 'rgba(230, 200, 138, 0.55)';
      ctx.fillRect(0, 0, 256, 14);
      ctx.fillRect(0, 242, 256, 14);
      drawDamageOverlay(ctx, damageStage);
      tex.needsUpdate = true;
    };
    img.src = photoDataUrl;
    return tex;
  }

  if (brand === 'pchome' || brand === 'momo' || brand === 'coupang') {
    drawBrandArtwork(ctx, brand);
    drawDamageOverlay(ctx, damageStage);
    return tex;
  }

  // Base kraft cardboard
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  // Corrugated paper fiber lines
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(60,35,15,0.06)';
    ctx.fillRect(0, y, 256, 1.5);
  }

  // Fiber speckles
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(70,40,15,0.12)' : 'rgba(255,240,210,0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // Packing tape strip across top/middle
  ctx.fillStyle = tapeColor;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, 22, 256, 26);
  ctx.fillRect(112, 0, 32, 256);
  ctx.globalAlpha = 1;

  // Hazard stripes for heavy or taped variants
  if (hazardStripes) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 196, 256, 30);
    ctx.fillStyle = '#18181b';
    for (let i = -30; i < 280; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 196);
      ctx.lineTo(i + 12, 196);
      ctx.lineTo(i + 24, 226);
      ctx.lineTo(i + 12, 226);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Shipping label / stencil
  if (label) {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 74, 88, 34);
    ctx.fillStyle = accentColor;
    ctx.font = 'bold 16px monospace';
    ctx.fillText(label, 28, 97);

    // Up arrows
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('↑ ↑', 194, 92);
  }

  drawDamageOverlay(ctx, damageStage);
  return tex;
}
