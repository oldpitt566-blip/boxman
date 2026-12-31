import * as THREE from 'three';
import { createCardboardTexture } from './textures.js';
import { CELL_SIZE, gridToWorld, resolveMazeCollision } from './maze.js';

export const ENEMY_TYPES = {
  courier: {
    name: '一般快遞箱人',
    hp: 65,
    speed: 3.5,
    damage: 10,
    attackRange: 1.9,
    attackCooldown: 1.15,
    windupRange: [0.28, 0.38],
    punchRange: [0.2, 0.27],
    radius: 0.65,
    fistColor: 0xdc2626,
    torsoSize: [0.95, 1.05, 0.72],
    headSize: [0.68, 0.64, 0.68],
    skin: { baseColor: '#c49a6c', tapeColor: '#e6c88a', label: 'FRAGILE', hazardStripes: false },
  },
  stalker: {
    name: '高瘦長條箱人',
    hp: 45,
    speed: 4.8,
    damage: 9,
    attackRange: 2.0,
    attackCooldown: 0.88,
    windupRange: [0.2, 0.28],
    punchRange: [0.15, 0.22],
    radius: 0.55,
    fistColor: 0xea580c,
    torsoSize: [0.7, 1.58, 0.56],
    headSize: [0.56, 0.56, 0.56],
    skin: { baseColor: '#9c6b3f', tapeColor: '#f97316', label: 'TALL', hazardStripes: false },
  },
  brute: {
    name: '重裝雙層大箱人',
    hp: 135,
    speed: 2.4,
    damage: 20,
    attackRange: 2.25,
    attackCooldown: 1.65,
    windupRange: [0.46, 0.62],
    punchRange: [0.28, 0.36],
    radius: 0.88,
    fistColor: 0x334155,
    torsoSize: [1.4, 1.25, 1.0],
    headSize: [0.84, 0.72, 0.84],
    skin: { baseColor: '#5c6452', tapeColor: '#eab308', label: 'HEAVY', hazardStripes: true },
  },
  mummy: {
    name: '膠帶小箱人',
    hp: 38,
    speed: 5.2,
    damage: 7,
    attackRange: 1.7,
    attackCooldown: 0.72,
    windupRange: [0.17, 0.24],
    punchRange: [0.13, 0.19],
    radius: 0.5,
    fistColor: 0xeab308,
    torsoSize: [0.76, 0.78, 0.72],
    headSize: [0.62, 0.56, 0.62],
    skin: { baseColor: '#e2c48d', tapeColor: '#facc15', label: 'FAST!', hazardStripes: true },
  },
  airmail: {
    name: '航空速遞箱人',
    hp: 55,
    speed: 4.3,
    damage: 11,
    attackRange: 1.85,
    attackCooldown: 0.85,
    windupRange: [0.18, 0.27],
    punchRange: [0.14, 0.2],
    radius: 0.6,
    fistColor: 0x2563eb,
    torsoSize: [0.88, 0.96, 0.84],
    headSize: [0.64, 0.58, 0.64],
    skin: { baseColor: '#cbd5e1', tapeColor: '#3b82f6', accentColor: '#1e3a8a', label: 'AIRMAIL', hazardStripes: false },
  },
  hazard: {
    name: '危化黑箱人',
    hp: 85,
    speed: 3.4,
    damage: 15,
    attackRange: 2.05,
    attackCooldown: 1.25,
    windupRange: [0.24, 0.48],
    punchRange: [0.16, 0.3],
    radius: 0.72,
    fistColor: 0x16a34a,
    torsoSize: [1.12, 1.15, 0.82],
    headSize: [0.72, 0.66, 0.72],
    skin: { baseColor: '#3f3a47', tapeColor: '#22c55e', accentColor: '#4ade80', label: 'HAZARD', hazardStripes: true },
  },
};

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

// Cache materials per (cacheKey, damageStage)
const materialCache = new Map();
function getCardboardMaterials(cacheKey, skin) {
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);
  const stages = [0, 1, 2].map((damageStage) => {
    const tex = createCardboardTexture({ ...skin, damageStage });
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.88,
      metalness: 0.02,
    });
  });
  materialCache.set(cacheKey, stages);
  return stages;
}

function getCustomPartMaterials(skinSpec) {
  const kraftStages = getCardboardMaterials('custom-kraft', {
    baseColor: '#c49a6c',
    tapeColor: '#e6c88a',
    label: '',
  });
  if (!skinSpec || skinSpec.brand === 'kraft') {
    return kraftStages;
  }
  if (skinSpec.brand === 'photo' && skinSpec.photoDataUrl) {
    const key = `photo-${skinSpec.photoDataUrl.slice(0, 64)}-${skinSpec.photoDataUrl.length}`;
    const photoStages = getCardboardMaterials(key, {
      brand: 'photo',
      photoDataUrl: skinSpec.photoDataUrl,
    });
    // BoxGeometry face order: [+X, -X, +Y, -Y, +Z (front), -Z (back)]
    return [0, 1, 2].map((s) => [
      kraftStages[s],
      kraftStages[s],
      kraftStages[s],
      kraftStages[s],
      photoStages[s],
      kraftStages[s],
    ]);
  }
  return getCardboardMaterials(`brand-${skinSpec.brand}`, { brand: skinSpec.brand });
}

/**
 * Deforms a subdivided BoxGeometry inward around a local-space impact point to create a physical dent.
 */
function dentGeometry(mesh, worldHitPoint, strength = 0.16, radius = 0.45) {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position;
  const localHit = mesh.worldToLocal(worldHitPoint.clone());

  // Direction toward box center (0,0,0) in local space
  const v = new THREE.Vector3();
  const rSq = radius * radius;

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const dSq = v.distanceToSquared(localHit);
    if (dSq < rSq) {
      const falloff = 1 - Math.sqrt(dSq) / radius;
      const inward = v.clone().normalize().negate();
      // Push vertex inward toward center of box
      v.addScaledVector(inward, strength * falloff);
      posAttr.setXYZ(i, v.x, v.y, v.z);
    }
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

function createFaceSprite(isAngry = true) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // Sharpie-drawn angry eyes & jagged mouth
  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';

  // Eyes
  ctx.beginPath();
  ctx.arc(38, 50, 9, 0, Math.PI * 2);
  ctx.arc(90, 50, 9, 0, Math.PI * 2);
  ctx.fill();

  if (isAngry) {
    // Angry eyebrows
    ctx.beginPath();
    ctx.moveTo(22, 32);
    ctx.lineTo(52, 42);
    ctx.moveTo(106, 32);
    ctx.lineTo(76, 42);
    ctx.stroke();
  }

  // Jagged cardboard mouth
  ctx.beginPath();
  ctx.moveTo(32, 90);
  ctx.lineTo(48, 80);
  ctx.lineTo(64, 92);
  ctx.lineTo(80, 80);
  ctx.lineTo(96, 90);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true });
}

export class CardboardEnemy {
  constructor(typeKey, spawnPos, scene, customSpec = null) {
    this.typeKey = typeKey;
    this.cfg = ENEMY_TYPES[typeKey] || ENEMY_TYPES.courier;
    this.maxHp = customSpec ? customSpec.hp || 70 : this.cfg.hp;
    this.hp = this.maxHp;
    this.damageStage = 0;
    this.dead = false;

    if (customSpec) {
      this.headMaterials = getCustomPartMaterials(customSpec.headSkin);
      this.bodyMaterials = getCustomPartMaterials(customSpec.bodySkin);
    } else {
      const baseMats = getCardboardMaterials(typeKey, this.cfg.skin);
      this.headMaterials = baseMats;
      this.bodyMaterials = baseMats;
    }

    this.group = new THREE.Group();
    this.group.position.copy(spawnPos);

    let tw, th, td, hw, hh, hd, legH, armH;
    if (customSpec) {
      [tw, th, td] = customSpec.torsoSize;
      [hw, hh, hd] = customSpec.headSize;
      legH = customSpec.legLen;
      armH = customSpec.armLen;
    } else {
      const [btw, bth, btd] = this.cfg.torsoSize;
      const [bhw, bhh, bhd] = this.cfg.headSize;
      tw = btw * randRange(0.82, 1.24);
      th = bth * randRange(0.82, 1.26);
      td = btd * randRange(0.8, 1.28);
      hw = bhw * randRange(0.84, 1.2);
      hh = bhh * randRange(0.84, 1.22);
      hd = bhd * randRange(0.84, 1.2);
      legH = randRange(0.45, 0.68);
      armH = th * 0.72;
    }

    this.torsoHeight = th;
    if (customSpec) {
      const speedMap = {
        fast: [0.18, 0.15, 0.75],
        normal: [0.3, 0.22, 1.1],
        slow: [0.5, 0.32, 1.55],
      };
      const [w, p, cd] = speedMap[customSpec.punchSpeed || 'normal'] || speedMap.normal;
      this.windupDuration = w;
      this.punchDuration = p;
      this.attackCooldown = cd;
    } else {
      this.windupDuration = randRange(this.cfg.windupRange[0], this.cfg.windupRange[1]);
      this.punchDuration = randRange(this.cfg.punchRange[0], this.cfg.punchRange[1]);
      this.attackCooldown = this.cfg.attackCooldown * randRange(0.75, 1.25);
    }

    const limbMat0 = Array.isArray(this.bodyMaterials[0]) ? this.bodyMaterials[0][0] : this.bodyMaterials[0];
    const headFlapMat0 = Array.isArray(this.headMaterials[0]) ? this.headMaterials[0][0] : this.headMaterials[0];

    // Legs
    const legGeo = new THREE.BoxGeometry(tw * 0.3, legH, td * 0.55);
    this.leftLeg = new THREE.Mesh(legGeo, limbMat0);
    this.leftLeg.position.set(-tw * 0.24, legH / 2, 0);
    this.rightLeg = new THREE.Mesh(legGeo, limbMat0);
    this.rightLeg.position.set(tw * 0.24, legH / 2, 0);
    this.group.add(this.leftLeg, this.rightLeg);

    // Torso (subdivided for real-time denting!)
    const torsoGeo = new THREE.BoxGeometry(tw, th, td, 5, 5, 5);
    this.torso = new THREE.Mesh(torsoGeo, this.bodyMaterials[0]);
    this.torso.position.set(0, legH + th / 2, 0);
    this.torso.castShadow = true;
    this.group.add(this.torso);

    // Loose top cardboard flap (pops open when damaged)
    this.flap = new THREE.Mesh(
      new THREE.BoxGeometry(tw * 0.85, 0.05, td * 0.45),
      limbMat0
    );
    this.flap.position.set(0, legH + th + 0.02, -td * 0.2);
    this.group.add(this.flap);

    // Head (subdivided for denting!)
    const headGeo = new THREE.BoxGeometry(hw, hh, hd, 4, 4, 4);
    this.head = new THREE.Mesh(headGeo, this.headMaterials[0]);
    this.head.position.set(0, legH + th + hh / 2 + 0.04, 0);
    this.head.castShadow = true;
    this.group.add(this.head);

    // Diverse style accessories per cardboard box person
    const accessory = customSpec ? 0 : Math.floor(Math.random() * 4);
    if (accessory === 0) {
      // Open double top flaps like cardboard ears
      const earGeo = new THREE.BoxGeometry(hw * 0.48, 0.04, hd * 0.78);
      const lEar = new THREE.Mesh(earGeo, headFlapMat0);
      lEar.position.set(-hw * 0.48, hh / 2 + 0.08, 0);
      lEar.rotation.z = 0.55;
      const rEar = new THREE.Mesh(earGeo, headFlapMat0);
      rEar.position.set(hw * 0.48, hh / 2 + 0.08, 0);
      rEar.rotation.z = -0.55;
      this.head.add(lEar, rEar);
    } else if (accessory === 1) {
      // Mini parcel hat stacked crookedly on top of head
      const miniBox = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 0.55, hh * 0.38, hd * 0.55),
        this.headMaterials[0]
      );
      miniBox.position.set(0, hh / 2 + hh * 0.19, 0);
      miniBox.rotation.y = randRange(-0.35, 0.35);
      this.head.add(miniBox);
    } else if (accessory === 2) {
      // Side handle / wing tabs on torso
      const tabGeo = new THREE.BoxGeometry(0.08, th * 0.25, td * 0.5);
      const lTab = new THREE.Mesh(tabGeo, this.bodyMaterials[0]);
      lTab.position.set(-tw / 2 - 0.04, th * 0.15, 0);
      const rTab = new THREE.Mesh(tabGeo, this.bodyMaterials[0]);
      rTab.position.set(tw / 2 + 0.04, th * 0.15, 0);
      this.torso.add(lTab, rTab);
    } else {
      // Reinforced shoulder armor flaps
      const padGeo = new THREE.BoxGeometry(tw * 0.32, 0.12, td * 0.85);
      const lPad = new THREE.Mesh(padGeo, this.bodyMaterials[0]);
      lPad.position.set(-tw * 0.46, th / 2 + 0.04, 0);
      const rPad = new THREE.Mesh(padGeo, this.bodyMaterials[0]);
      rPad.position.set(tw * 0.46, th / 2 + 0.04, 0);
      this.torso.add(lPad, rPad);
    }

    // Face decal on front of head (+Z), skipped when head uses a custom uploaded photo
    const hasCustomHeadPhoto =
      customSpec?.headSkin?.brand === 'photo' && Boolean(customSpec?.headSkin?.photoDataUrl);
    if (!hasCustomHeadPhoto) {
      const facePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(hw * 0.85, hh * 0.85),
        createFaceSprite(true)
      );
      facePlane.position.set(0, 0, hd / 2 + 0.01);
      this.head.add(facePlane);
    }

    // Arms with colored boxing fists
    const armW = tw * 0.24;
    const armGeo = new THREE.BoxGeometry(armW, armH, armW);
    const fistGeo = new THREE.BoxGeometry(armW * 1.35, armW * 1.35, armW * 1.45);
    const fistMat = new THREE.MeshStandardMaterial({ color: this.cfg.fistColor, roughness: 0.45 });

    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-tw / 2 - armW * 0.55, legH + th * 0.85, 0);
    this.leftArm = new THREE.Mesh(armGeo, limbMat0);
    this.leftArm.position.y = -armH * 0.35;
    this.leftFist = new THREE.Mesh(fistGeo, fistMat);
    this.leftFist.position.set(0, -armH * 0.72, armW * 0.25);
    this.leftArmPivot.add(this.leftArm, this.leftFist);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(tw / 2 + armW * 0.55, legH + th * 0.85, 0);
    this.rightArm = new THREE.Mesh(armGeo, limbMat0);
    this.rightArm.position.y = -armH * 0.35;
    this.rightFist = new THREE.Mesh(fistGeo, fistMat);
    this.rightFist.position.set(0, -armH * 0.72, armW * 0.25);
    this.rightArmPivot.add(this.rightArm, this.rightFist);

    this.group.add(this.leftArmPivot, this.rightArmPivot);

    // Tag meshes for raycasting
    this.hitMeshes = [this.torso, this.head, this.leftArm, this.rightArm, this.leftFist, this.rightFist];
    for (const m of this.hitMeshes) {
      m.userData.enemy = this;
    }

    scene.add(this.group);

    // AI / combat state
    this.walkPhase = Math.random() * Math.PI * 2;
    this.attackTimer = 0;
    this.windupTimer = 0;
    this.isWindingUp = false;
    this.punchAnimTimer = 0;
    this.punchHand = 1; // 1 = right, -1 = left
    this.isGuarding = false;
    this.guardTimer = 0;
    this.guardCooldown = 0;
    this.hitStun = 0;
    this.knockbackVel = new THREE.Vector3();
    this.alerted = false;
  }

  takeDamage(amount, hitPoint, knockDir, isHeavy = false) {
    if (this.dead) return { killed: false, blocked: false, guardBroken: false };

    let blocked = false;
    let guardBroken = false;
    let actualDmg = amount;

    if (this.isGuarding) {
      if (isHeavy) {
        this.isGuarding = false;
        this.guardTimer = 0;
        this.guardCooldown = 2.5;
        guardBroken = true;
      } else {
        actualDmg = Math.max(2, Math.round(amount * 0.22));
        blocked = true;
      }
    }

    this.hp = Math.max(0, this.hp - actualDmg);
    this.alerted = true;
    this.isWindingUp = false;

    if (blocked) {
      // Blocked jab: slight pushback, no dent, keep guard up
      this.knockbackVel.copy(knockDir).setY(0).normalize().multiplyScalar(2.2);
    } else {
      this.hitStun = guardBroken ? 0.6 : isHeavy ? 0.35 : 0.16;
      // Physical vertex dent on torso or head
      const targetMesh = hitPoint.y > this.torso.getWorldPosition(new THREE.Vector3()).y + this.torsoHeight * 0.35
        ? this.head
        : this.torso;
      dentGeometry(targetMesh, hitPoint, isHeavy ? 0.24 : 0.14, isHeavy ? 0.58 : 0.42);

      // Knockback
      const kbForce = isHeavy ? 11.5 : 5.2;
      this.knockbackVel.copy(knockDir).setY(0).normalize().multiplyScalar(kbForce);

      // Chance to raise guard after taking a light jab
      if (!isHeavy && this.guardCooldown <= 0 && Math.random() < 0.42) {
        this.isGuarding = true;
        this.guardTimer = 1.1;
        this.guardCooldown = 2.6;
      }
    }

    // Update visual damage stage (creases -> torn holes + crooked head/flap)
    const ratio = this.hp / this.maxHp;
    const newStage = ratio <= 0.38 ? 2 : ratio <= 0.72 ? 1 : 0;
    if (newStage !== this.damageStage) {
      this.damageStage = newStage;
      const bMat = this.bodyMaterials[newStage];
      const hMat = this.headMaterials[newStage];
      const limbMat = Array.isArray(bMat) ? bMat[0] : bMat;
      this.torso.material = bMat;
      this.head.material = hMat;
      this.leftArm.material = limbMat;
      this.rightArm.material = limbMat;
      this.leftLeg.material = limbMat;
      this.rightLeg.material = limbMat;
    }

    if (this.damageStage >= 1) {
      this.head.rotation.z = (Math.random() - 0.5) * 0.28;
      this.flap.rotation.x = -0.55;
    }
    if (this.damageStage >= 2) {
      this.head.rotation.z = 0.32;
      this.leftArmPivot.rotation.z = 0.45;
    }

    if (this.hp <= 0) {
      this.dead = true;
      return { killed: true, blocked, guardBroken };
    }
    return { killed: false, blocked, guardBroken };
  }

  update(dt, playerPos, grid, onAttackPlayer) {
    if (this.dead) return;

    // Apply knockback
    if (this.knockbackVel.lengthSq() > 0.05) {
      this.group.position.addScaledVector(this.knockbackVel, dt);
      this.knockbackVel.multiplyScalar(Math.pow(0.01, dt));
      resolveMazeCollision(this.group.position, this.cfg.radius, grid);
    }

    if (this.hitStun > 0) {
      this.hitStun -= dt;
      // Recoil tilt
      this.torso.rotation.x = -0.25;
      return;
    }
    this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, 0, dt * 10);

    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.group.position);
    toPlayer.y = 0;
    const dist = toPlayer.length();

    if (dist < 14) {
      this.alerted = true;
    }

    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.guardCooldown > 0) this.guardCooldown -= dt;

    if (this.isGuarding) {
      this.guardTimer -= dt;
      // Raise both arms & fists tightly in front of face/chest
      this.leftArmPivot.rotation.x = -1.55;
      this.rightArmPivot.rotation.x = -1.55;
      this.leftArmPivot.rotation.z = -0.45;
      this.rightArmPivot.rotation.z = 0.45;
      this.leftArmPivot.position.z = 0.24;
      this.rightArmPivot.position.z = 0.24;
      if (this.guardTimer <= 0 || dist > this.cfg.attackRange + 1.5) {
        this.isGuarding = false;
        this.leftArmPivot.rotation.z = this.damageStage >= 2 ? 0.45 : 0;
        this.rightArmPivot.rotation.z = 0;
        this.leftArmPivot.position.z = 0;
        this.rightArmPivot.position.z = 0;
      } else {
        return;
      }
    }

    if (!this.alerted) {
      // Idle gentle sway
      this.walkPhase += dt * 2;
      this.group.position.y = Math.sin(this.walkPhase) * 0.03;
      return;
    }

    // Face player
    const targetAngle = Math.atan2(toPlayer.x, toPlayer.z);
    this.group.rotation.y = targetAngle;

    if (this.isWindingUp) {
      this.windupTimer -= dt;
      // Pull back punching arm & twist torso to telegraph punch
      const windProgress = 1 - Math.max(0, this.windupTimer / this.windupDuration);
      if (this.punchHand === 1) {
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(-0.4, 0.55, windProgress);
        this.rightArmPivot.position.z = -0.22 * windProgress;
        this.leftArmPivot.rotation.x = -1.2;
        this.torso.rotation.y = -0.38 * windProgress;
      } else {
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(-0.4, 0.55, windProgress);
        this.leftArmPivot.position.z = -0.22 * windProgress;
        this.rightArmPivot.rotation.x = -1.2;
        this.torso.rotation.y = 0.38 * windProgress;
      }

      if (this.windupTimer <= 0) {
        this.isWindingUp = false;
        this.attackTimer = this.attackCooldown;
        this.punchAnimTimer = this.punchDuration;
        if (dist <= this.cfg.attackRange + 0.65) {
          onAttackPlayer(this.cfg.damage);
        }
      }
      return;
    }

    if (this.punchAnimTimer > 0) {
      this.punchAnimTimer -= dt;
      const p = Math.sin((this.punchAnimTimer / this.punchDuration) * Math.PI);
      if (this.punchHand === 1) {
        this.rightArmPivot.rotation.x = -1.55 * p;
        this.rightArmPivot.position.z = 0.55 * p;
        this.torso.rotation.y = 0.42 * p;
      } else {
        this.leftArmPivot.rotation.x = -1.55 * p;
        this.leftArmPivot.position.z = 0.55 * p;
        this.torso.rotation.y = -0.42 * p;
      }
      if (this.punchAnimTimer <= 0) {
        this.rightArmPivot.position.z = 0;
        this.leftArmPivot.position.z = 0;
        this.torso.rotation.y = 0;
        this.punchHand *= -1;
      }
      return;
    }

    this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, 0, dt * 10);
    this.rightArmPivot.position.z = 0;
    this.leftArmPivot.position.z = 0;

    if (dist > this.cfg.attackRange) {
      // Chase player
      const dir = toPlayer.normalize();
      this.group.position.addScaledVector(dir, this.cfg.speed * dt);
      resolveMazeCollision(this.group.position, this.cfg.radius, grid);

      // Walk animation
      this.walkPhase += dt * this.cfg.speed * 2.6;
      const swing = Math.sin(this.walkPhase) * 0.7;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.7 - 0.5;
      this.rightArmPivot.rotation.x = swing * 0.7 - 0.5;
      this.group.position.y = this.typeKey === 'mummy'
        ? Math.abs(Math.sin(this.walkPhase)) * 0.22
        : Math.abs(Math.sin(this.walkPhase)) * 0.06;
    } else if (this.attackTimer <= 0) {
      // Start punch windup with this enemy's unique speed
      this.isWindingUp = true;
      this.windupTimer = this.windupDuration;
    } else {
      // Boxing guard stance while waiting for cooldown
      this.walkPhase += dt * 4;
      this.leftArmPivot.rotation.x = -1.25 + Math.sin(this.walkPhase) * 0.08;
      this.rightArmPivot.rotation.x = -1.25 - Math.sin(this.walkPhase) * 0.08;
    }
  }
}

/**
 * Spawns a varied squad of cardboard enemies in reachable maze cells away from start (1,1).
 */
export function spawnMazeEnemies(
  grid,
  stage,
  scene,
  exitCell,
  startCell = { gx: 1, gy: 1 },
  customOptions = null
) {
  const size = grid.length;
  const candidates = [];

  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (grid[y][x] !== 0) continue;
      const distFromStart = Math.abs(x - startCell.gx) + Math.abs(y - startCell.gy);
      if (distFromStart < 4) continue;
      if (x === exitCell.gx && y === exitCell.gy) continue;
      candidates.push({ gx: x, gy: y });
    }
  }

  // Shuffle candidates
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const count = Math.min(candidates.length, 8 + stage * 3);
  const typeKeys = Object.keys(ENEMY_TYPES);
  const customList = customOptions?.boxes || [];
  const onlyCustom = Boolean(customOptions?.onlyCustom && customList.length > 0);
  const enemies = [];

  for (let i = 0; i < count; i++) {
    const cell = candidates[i];
    const pos = gridToWorld(cell.gx, cell.gy);
    const typeKey = typeKeys[i % typeKeys.length];

    if (onlyCustom || (customList.length > 0 && i % 2 === 0)) {
      const customSpec = customList[i % customList.length];
      enemies.push(new CardboardEnemy(typeKey, pos, scene, customSpec));
    } else {
      enemies.push(new CardboardEnemy(typeKey, pos, scene));
    }
  }

  return enemies;
}
