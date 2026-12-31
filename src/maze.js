import * as THREE from 'three';
import { createFloorTexture, createMazeWallTexture } from './textures.js';

export const CELL_SIZE = 5.2;
export const WALL_HEIGHT = 4.4;

export const MAZE_THEMES = [
  {
    id: 'warehouse',
    name: '📦 紙箱物流倉庫',
    fogColor: 0x0d1017,
    ceilColor: 0x181b22,
    lightColor: 0xffe4b5,
    bulbColor: 0xfff3d1,
  },
  {
    id: 'lab',
    name: '🧪 地下生醫實驗室',
    fogColor: 0x091722,
    ceilColor: 0x1e293b,
    lightColor: 0xa5f3fc,
    bulbColor: 0x22d3ee,
  },
  {
    id: 'factory',
    name: '⚙️ 廢棄鋼鐵工廠',
    fogColor: 0x140e0a,
    ceilColor: 0x1c1917,
    lightColor: 0xfdba74,
    bulbColor: 0xf59e0b,
  },
  {
    id: 'neon',
    name: '🌃 賽博霓虹夜城',
    fogColor: 0x0a0518,
    ceilColor: 0x090d16,
    lightColor: 0xf472b6,
    bulbColor: 0xec4899,
  },
  {
    id: 'dungeon',
    name: '🪵 古代木箱地牢',
    fogColor: 0x120d09,
    ceilColor: 0x1c1613,
    lightColor: 0xffb36b,
    bulbColor: 0xf97316,
  },
];

export function pickRandomStartCell(grid) {
  const size = grid.length;
  const corners = [
    { gx: 1, gy: 1 },
    { gx: size - 2, gy: 1 },
    { gx: 1, gy: size - 2 },
    { gx: size - 2, gy: size - 2 },
  ].filter((c) => grid[c.gy][c.gx] === 0);
  return corners[Math.floor(Math.random() * corners.length)] || { gx: 1, gy: 1 };
}

/**
 * Picks an initial yaw facing the longest open corridor from the start cell.
 */
export function pickOpenStartYaw(grid, startCell) {
  const size = grid.length;
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  let bestDist = 0;
  let bestDir = dirs[0];

  for (const [dx, dy] of dirs) {
    let dist = 0;
    let cx = startCell.gx + dx;
    let cy = startCell.gy + dy;
    while (cx > 0 && cx < size - 1 && cy > 0 && cy < size - 1 && grid[cy][cx] === 0) {
      dist++;
      cx += dx;
      cy += dy;
    }
    if (dist > bestDist) {
      bestDist = dist;
      bestDir = [dx, dy];
    }
  }

  return Math.atan2(-bestDir[0], -bestDir[1]);
}

/**
 * Generates a 2D maze grid (1 = wall, 0 = floor).
 * Size must be odd (e.g. 11, 13, 15).
 */
export function generateMazeGrid(size = 13) {
  const grid = Array.from({ length: size }, () => Array(size).fill(1));

  function carve(x, y) {
    grid[y][x] = 0;
    const dirs = [
      [0, -2],
      [2, 0],
      [0, 2],
      [-2, 0],
    ];
    // Shuffle
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx > 0 && nx < size - 1 && ny > 0 && ny < size - 1 && grid[ny][nx] === 1) {
        grid[y + dy / 2][x + dx / 2] = 0;
        carve(nx, ny);
      }
    }
  }

  carve(1, 1);

  // Add a few extra loops so combat has flanking/escape routes
  const extraOpenings = Math.floor(size * 0.8);
  for (let i = 0; i < extraOpenings; i++) {
    const rx = 2 + Math.floor(Math.random() * (size - 4));
    const ry = 2 + Math.floor(Math.random() * (size - 4));
    if (grid[ry][rx] === 1) {
      const horiz = grid[ry][rx - 1] === 0 && grid[ry][rx + 1] === 0;
      const vert = grid[ry - 1][rx] === 0 && grid[ry + 1][rx] === 0;
      if (horiz || vert) {
        grid[ry][rx] = 0;
      }
    }
  }

  return grid;
}

export function gridToWorld(gx, gy) {
  return new THREE.Vector3(gx * CELL_SIZE, 0, gy * CELL_SIZE);
}

export function worldToGrid(wx, wz) {
  return {
    gx: Math.round(wx / CELL_SIZE),
    gy: Math.round(wz / CELL_SIZE),
  };
}

/**
 * Finds the furthest reachable floor cell from (1, 1) using BFS for the exit portal.
 */
export function findFurthestCell(grid, startX = 1, startY = 1) {
  const size = grid.length;
  const dist = Array.from({ length: size }, () => Array(size).fill(-1));
  const queue = [[startX, startY]];
  dist[startY][startX] = 0;
  let best = { gx: startX, gy: startY, d: 0 };

  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const d = dist[y][x];
    if (d > best.d) {
      best = { gx: x, gy: y, d };
    }
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < size && ny >= 0 && ny < size && grid[ny][nx] === 0 && dist[ny][nx] === -1) {
        dist[ny][nx] = d + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return best;
}

/**
 * Builds the 3D maze meshes, floor, ceiling, lights, and exit portal.
 */
export function buildMazeScene(scene, grid, theme = MAZE_THEMES[0], startCell = { gx: 1, gy: 1 }) {
  const group = new THREE.Group();
  const size = grid.length;
  const totalSpan = size * CELL_SIZE;

  scene.background = new THREE.Color(theme.fogColor);
  scene.fog = new THREE.FogExp2(theme.fogColor, 0.032);

  const wallTex = createMazeWallTexture(theme.id);
  const floorTex = createFloorTexture(theme.id);
  floorTex.repeat.set(size * 2, size * 2);

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: theme.id === 'neon' ? 0.45 : 0.85,
    metalness: theme.id === 'lab' || theme.id === 'neon' ? 0.2 : 0.05,
  });

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: theme.id === 'neon' ? 0.4 : 0.9,
    metalness: 0.1,
  });

  const ceilMat = new THREE.MeshStandardMaterial({
    color: theme.ceilColor,
    roughness: 0.95,
  });

  // Floor & Ceiling
  const planeGeo = new THREE.PlaneGeometry(totalSpan, totalSpan);
  const floor = new THREE.Mesh(planeGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((totalSpan - CELL_SIZE) / 2, 0, (totalSpan - CELL_SIZE) / 2);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(planeGeo, ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set((totalSpan - CELL_SIZE) / 2, WALL_HEIGHT, (totalSpan - CELL_SIZE) / 2);
  group.add(ceiling);

  // Merge wall boxes using InstancedMesh for high FPS
  let wallCount = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y][x] === 1) wallCount++;
    }
  }

  const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
  const wallInstanced = new THREE.InstancedMesh(wallGeo, wallMat, wallCount);
  wallInstanced.castShadow = true;
  wallInstanced.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y][x] === 1) {
        dummy.position.set(x * CELL_SIZE, WALL_HEIGHT / 2, y * CELL_SIZE);
        dummy.updateMatrix();
        wallInstanced.setMatrixAt(idx++, dummy.matrix);
      }
    }
  }
  wallInstanced.instanceMatrix.needsUpdate = true;
  group.add(wallInstanced);

  // Ceiling corridor lights every few cells
  for (let y = 1; y < size - 1; y += 3) {
    for (let x = 1; x < size - 1; x += 3) {
      if (grid[y][x] === 0) {
        const light = new THREE.PointLight(theme.lightColor, 16, CELL_SIZE * 3.4, 1.6);
        light.position.set(x * CELL_SIZE, WALL_HEIGHT - 0.35, y * CELL_SIZE);
        group.add(light);

        const bulb = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.12, 0.8),
          new THREE.MeshBasicMaterial({ color: theme.bulbColor })
        );
        bulb.position.set(x * CELL_SIZE, WALL_HEIGHT - 0.08, y * CELL_SIZE);
        group.add(bulb);
      }
    }
  }

  // Exit Portal at furthest cell from random startCell
  const exitCell = findFurthestCell(grid, startCell.gx, startCell.gy);
  const exitPos = gridToWorld(exitCell.gx, exitCell.gy);

  const exitGroup = new THREE.Group();
  exitGroup.position.copy(exitPos);

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.6, 0.18, 24),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.8,
    })
  );
  pad.position.y = 0.09;
  exitGroup.add(pad);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.2, 0.1, 12, 32),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 })
  );
  ring.position.y = 1.8;
  exitGroup.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 1.2, WALL_HEIGHT, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    })
  );
  beam.position.y = WALL_HEIGHT / 2;
  exitGroup.add(beam);

  const exitLight = new THREE.PointLight(0x4ade80, 28, CELL_SIZE * 4, 1.4);
  exitLight.position.y = 2.2;
  exitGroup.add(exitLight);

  group.add(exitGroup);
  scene.add(group);

  return {
    group,
    exitCell,
    exitPos,
    exitRing: ring,
    exitBeam: beam,
  };
}

/**
 * Resolves circle-vs-grid-wall collision so the entity slides smoothly along walls.
 */
export function resolveMazeCollision(pos, radius, grid) {
  const size = grid.length;
  const minGx = Math.max(0, Math.floor((pos.x - radius) / CELL_SIZE + 0.5));
  const maxGx = Math.min(size - 1, Math.floor((pos.x + radius) / CELL_SIZE + 0.5));
  const minGy = Math.max(0, Math.floor((pos.z - radius) / CELL_SIZE + 0.5));
  const maxGy = Math.min(size - 1, Math.floor((pos.z + radius) / CELL_SIZE + 0.5));

  const half = CELL_SIZE / 2;

  for (let gy = minGy; gy <= maxGy; gy++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      if (grid[gy][gx] !== 1) continue;

      const wx = gx * CELL_SIZE;
      const wz = gy * CELL_SIZE;
      const closestX = Math.max(wx - half, Math.min(pos.x, wx + half));
      const closestZ = Math.max(wz - half, Math.min(pos.z, wz + half));

      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          // Fallback push out
          pos.x += radius;
        }
      }
    }
  }
}
