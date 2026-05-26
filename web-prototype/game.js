const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const bg = new Image();
bg.src = "./assets/inkblade-reference.png";

const ui = {
  hpFill: document.querySelector("#hp-fill"),
  qiFill: document.querySelector("#qi-fill"),
  hpText: document.querySelector("#hp-text"),
  qiText: document.querySelector("#qi-text"),
  charges: document.querySelector("#charges"),
  souls: document.querySelector("#soul-text"),
  progress: document.querySelector("#progress-text"),
  comboBox: document.querySelector("#combo-box"),
  comboCount: document.querySelector("#combo-count"),
  comboBonus: document.querySelector("#combo-bonus"),
  mapDot: document.querySelector("#map-dot"),
  slots: [...document.querySelectorAll(".slot")],
};

const input = {
  held: new Set(),
  pressed: new Set(),
};

const world = {
  width: 3200,
  cameraX: 0,
  time: 0,
  shake: 0,
  souls: 1286,
  progress: 0.36,
};

const player = {
  x: 420,
  y: 0,
  vx: 0,
  vy: 0,
  facing: 1,
  hp: 812,
  maxHp: 1000,
  qi: 120,
  maxQi: 150,
  combo: 0,
  comboTimer: 0,
  invuln: 0,
  attacking: 0,
  dash: 0,
  deadTimer: 0,
};

const cooldowns = {
  attack: 0,
  crescent: 0,
  shadow: 0,
  ultimate: 0,
  potion: 0,
};

const enemies = [];
const effects = [];
const texts = [];
const projectiles = [];
const particles = [];

let W = 0;
let H = 0;
let DPR = 1;
let last = performance.now();

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.max(320, window.innerWidth);
  H = Math.max(360, window.innerHeight);
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

function groundY() {
  return H * 0.675;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function isDown(...keys) {
  return keys.some((key) => input.held.has(key));
}

function wasPressed(...keys) {
  return keys.some((key) => input.pressed.has(key));
}

function addText(text, x, y, color = "#fff2e0", size = 30) {
  texts.push({ text, x, y, vy: -42, life: 0.82, maxLife: 0.82, color, size });
}

function addParticles(x, y, color, count, spread = 1) {
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x,
      y,
      vx: rand(-210, 210) * spread,
      vy: rand(-240, -35) * spread,
      r: rand(2, 9),
      color,
      life: rand(0.32, 0.82),
      maxLife: rand(0.5, 1),
    });
  }
}

function spawnEnemy(x, type = "guard") {
  const elite = type === "brute";
  enemies.push({
    x,
    y: 0,
    vx: 0,
    hp: elite ? 160 : 86,
    maxHp: elite ? 160 : 86,
    type,
    radius: elite ? 38 : 27,
    attackCd: rand(0.5, 1.3),
    hit: 0,
    alive: true,
  });
}

function seedWave() {
  enemies.length = 0;
  spawnEnemy(820);
  spawnEnemy(1220, "brute");
  spawnEnemy(1630);
  spawnEnemy(2100);
  spawnEnemy(2520, "brute");
}

function resetPlayer() {
  player.x = 420;
  player.y = 0;
  player.vx = 0;
  player.vy = 0;
  player.hp = player.maxHp;
  player.qi = 85;
  player.combo = 0;
  player.comboTimer = 0;
  player.deadTimer = 0;
  world.souls = 1286;
  seedWave();
}

function spendQi(amount) {
  if (player.qi < amount) return false;
  player.qi -= amount;
  return true;
}

function rewardCombo() {
  player.combo += 1;
  player.comboTimer = 1.45;
  player.qi = clamp(player.qi + 8, 0, player.maxQi);
}

function hitEnemy(enemy, damage, knock = 120) {
  if (!enemy.alive) return;
  const bonus = 1 + Math.min(player.combo, 30) * 0.012;
  const total = Math.round(damage * bonus);
  enemy.hp -= total;
  enemy.hit = 0.22;
  enemy.vx += player.facing * knock;
  rewardCombo();
  addText(String(total), enemy.x, enemy.y + 92, total > 80 ? "#fffbf3" : "#f7d9c4", total > 80 ? 38 : 25);
  addParticles(enemy.x, groundY() - enemy.y - 45, "rgba(6, 7, 7, 0.86)", total > 80 ? 34 : 18, 0.8);
  addParticles(enemy.x, groundY() - enemy.y - 46, "rgba(83, 239, 229, 0.68)", 8, 0.55);
  world.shake = Math.max(world.shake, total > 80 ? 10 : 5);

  if (enemy.hp <= 0) {
    enemy.alive = false;
    world.souls += enemy.type === "brute" ? 46 : 23;
    addText("+魂", enemy.x, enemy.y + 120, "#7df9ee", 26);
    addParticles(enemy.x, groundY() - enemy.y - 50, "rgba(2, 2, 2, 0.95)", 46, 1.1);
  }
}

function meleeAttack() {
  if (cooldowns.attack > 0) return;
  cooldowns.attack = 0.24;
  player.attacking = 0.18;
  effects.push({ type: "slash", x: player.x + player.facing * 60, y: player.y + 56, facing: player.facing, life: 0.22, maxLife: 0.22 });

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const dx = (enemy.x - player.x) * player.facing;
    if (dx > 8 && dx < 132 && Math.abs(enemy.y - player.y) < 82) {
      hitEnemy(enemy, 28, 165);
    }
  }
}

function crescentSkill() {
  if (cooldowns.crescent > 0 || !spendQi(24)) return;
  cooldowns.crescent = 1.8;
  player.attacking = 0.28;
  projectiles.push({
    x: player.x + player.facing * 58,
    y: player.y + 60,
    vx: player.facing * 720,
    life: 0.85,
    hit: new WeakSet(),
  });
  effects.push({ type: "ring", x: player.x, y: player.y + 48, life: 0.3, maxLife: 0.3 });
}

function shadowStep() {
  if (cooldowns.shadow > 0 || !spendQi(18)) return;
  cooldowns.shadow = 2.2;
  player.dash = 0.22;
  player.invuln = 0.46;
  player.vx = player.facing * 980;
  effects.push({ type: "afterimage", x: player.x, y: player.y, facing: player.facing, life: 0.38, maxLife: 0.38 });
  addParticles(player.x, groundY() - player.y - 38, "rgba(82, 241, 230, 0.55)", 22, 0.6);
}

function ultimate() {
  if (cooldowns.ultimate > 0 || !spendQi(80)) return;
  cooldowns.ultimate = 7.5;
  player.attacking = 0.55;
  world.shake = 18;
  effects.push({ type: "ultimate", x: player.x, y: player.y + 60, life: 0.72, maxLife: 0.72 });
  for (const enemy of enemies) {
    if (enemy.alive && Math.abs(enemy.x - player.x) < 360) {
      hitEnemy(enemy, 118, enemy.x > player.x ? 360 : -360);
    }
  }
}

function potion() {
  if (cooldowns.potion > 0 || player.hp >= player.maxHp) return;
  cooldowns.potion = 5.2;
  player.hp = clamp(player.hp + 180, 0, player.maxHp);
  addText("+180", player.x, player.y + 100, "#7df9ee", 26);
  addParticles(player.x, groundY() - player.y - 40, "rgba(91, 249, 231, 0.68)", 22, 0.65);
}

function handleActions() {
  if (wasPressed("KeyJ", "attack")) meleeAttack();
  if (wasPressed("KeyK", "Digit2", "crescent")) crescentSkill();
  if (wasPressed("KeyL", "Digit3", "shadow")) shadowStep();
  if (wasPressed("KeyR", "Digit4", "ultimate")) ultimate();
  if (wasPressed("KeyQ", "potion")) potion();
}

function updatePlayer(dt) {
  if (player.deadTimer > 0) {
    player.deadTimer -= dt;
    if (player.deadTimer <= 0) resetPlayer();
    return;
  }

  const left = isDown("KeyA", "ArrowLeft");
  const right = isDown("KeyD", "ArrowRight");
  const accel = player.dash > 0 ? 0 : 2350;
  const maxSpeed = player.dash > 0 ? 920 : 360;

  if (left) {
    player.vx -= accel * dt;
    player.facing = -1;
  }
  if (right) {
    player.vx += accel * dt;
    player.facing = 1;
  }
  if (!left && !right && player.dash <= 0) {
    player.vx *= Math.pow(0.001, dt);
  }

  if (wasPressed("KeyW", "ArrowUp", "Space") && player.y <= 0.5) {
    player.vy = 650;
    addParticles(player.x, groundY() - 10, "rgba(11, 11, 11, 0.6)", 10, 0.45);
  }

  player.vy -= 1720 * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, 160, world.width - 160);
  player.vx = clamp(player.vx, -maxSpeed, maxSpeed);

  if (player.y < 0) {
    player.y = 0;
    player.vy = 0;
  }

  player.invuln = Math.max(0, player.invuln - dt);
  player.attacking = Math.max(0, player.attacking - dt);
  player.dash = Math.max(0, player.dash - dt);

  if (player.comboTimer > 0) {
    player.comboTimer -= dt;
  } else {
    player.combo = 0;
  }

  player.qi = clamp(player.qi + dt * 3, 0, player.maxQi);
}

function updateEnemies(dt) {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.hit = Math.max(0, enemy.hit - dt);
    const dx = player.x - enemy.x;
    const dist = Math.abs(dx);
    const speed = enemy.type === "brute" ? 88 : 132;

    if (enemy.hit <= 0 && player.deadTimer <= 0) {
      if (dist > 64) {
        enemy.vx += Math.sign(dx) * speed * 4.5 * dt;
      } else {
        enemy.vx *= Math.pow(0.04, dt);
        enemy.attackCd -= dt;
        if (enemy.attackCd <= 0) {
          enemy.attackCd = enemy.type === "brute" ? 1.4 : 1.1;
          effects.push({ type: "enemySlash", x: enemy.x, y: enemy.y + 45, facing: Math.sign(dx), life: 0.24, maxLife: 0.24 });
          if (player.invuln <= 0 && Math.abs(player.x - enemy.x) < 90 && Math.abs(player.y - enemy.y) < 90) {
            player.hp -= enemy.type === "brute" ? 74 : 42;
            player.invuln = 0.42;
            player.combo = 0;
            world.shake = Math.max(world.shake, 11);
            addText("破", player.x, player.y + 96, "#f3d0c9", 33);
            if (player.hp <= 0) {
              player.hp = 0;
              player.deadTimer = 2.2;
              addText("再入江湖", player.x, player.y + 130, "#fff2e0", 40);
            }
          }
        }
      }
    }

    enemy.vx *= Math.pow(0.015, dt);
    enemy.x += clamp(enemy.vx, -270, 270) * dt;
  }

  if (enemies.every((enemy) => !enemy.alive)) {
    seedWave();
    player.x = 420;
    world.progress = clamp(world.progress + 0.08, 0, 0.98);
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i -= 1) {
    const p = projectiles[i];
    p.x += p.vx * dt;
    p.life -= dt;
    for (const enemy of enemies) {
      if (!enemy.alive || p.hit.has(enemy)) continue;
      if (Math.abs(enemy.x - p.x) < 58 && Math.abs(enemy.y + 55 - p.y) < 70) {
        p.hit.add(enemy);
        hitEnemy(enemy, 48, Math.sign(p.vx) * 280);
      }
    }
    if (p.life <= 0) projectiles.splice(i, 1);
  }
}

function updateEffects(list, dt) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    list[i].life -= dt;
    if (list[i].life <= 0) list.splice(i, 1);
  }
}

function updateTexts(dt) {
  for (let i = texts.length - 1; i >= 0; i -= 1) {
    const text = texts[i];
    text.y += text.vy * dt;
    text.vy += 60 * dt;
    text.life -= dt;
    if (text.life <= 0) texts.splice(i, 1);
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 460 * dt;
    p.vx *= Math.pow(0.02, dt);
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function update(dt) {
  world.time += dt;
  world.shake = Math.max(0, world.shake - dt * 28);
  Object.keys(cooldowns).forEach((key) => {
    cooldowns[key] = Math.max(0, cooldowns[key] - dt);
  });

  handleActions();
  updatePlayer(dt);
  updateEnemies(dt);
  updateProjectiles(dt);
  updateEffects(effects, dt);
  updateTexts(dt);
  updateParticles(dt);

  const target = player.x - W * 0.46;
  world.cameraX += (clamp(target, 0, world.width - W) - world.cameraX) * (1 - Math.pow(0.001, dt));
  world.progress = clamp(player.x / world.width, world.progress, 0.99);
  input.pressed.clear();
}

function screenX(x, parallax = 1) {
  return x - world.cameraX * parallax;
}

function screenY(y) {
  return groundY() - y;
}

function drawBackground() {
  ctx.fillStyle = "#c8c4ba";
  ctx.fillRect(0, 0, W, H);

  if (bg.complete && bg.naturalWidth) {
    const scale = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
    const sw = bg.naturalWidth * scale;
    const sh = bg.naturalHeight * scale;
    const sx = (W - sw) * 0.5 - (world.cameraX / world.width - 0.3) * 110;
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.filter = "grayscale(0.9) contrast(1.1) brightness(1.06)";
    ctx.drawImage(bg, sx, (H - sh) * 0.5, sw, sh);
    ctx.restore();
  }

  const mist = ctx.createLinearGradient(0, H * 0.18, 0, H * 0.78);
  mist.addColorStop(0, "rgba(236, 232, 221, 0.58)");
  mist.addColorStop(0.45, "rgba(218, 216, 209, 0.24)");
  mist.addColorStop(1, "rgba(24, 25, 25, 0.26)");
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  for (let layer = 0; layer < 3; layer += 1) {
    const alpha = [0.13, 0.18, 0.24][layer];
    const base = H * (0.55 + layer * 0.075);
    const height = H * (0.13 + layer * 0.025);
    const offset = world.cameraX * (0.09 + layer * 0.07);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = layer === 0 ? "#343838" : "#111313";
    ctx.beginPath();
    ctx.moveTo(-40, H);
    for (let x = -40; x <= W + 60; x += 34) {
      const n =
        Math.sin((x + offset) * 0.008 + layer * 1.7) * 0.52 +
        Math.sin((x + offset) * 0.017 + layer * 0.8) * 0.24 +
        Math.sin((x + offset) * 0.032) * 0.12;
      ctx.lineTo(x, base - height * (0.78 + n));
    }
    ctx.lineTo(W + 60, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i += 1) {
    const base = ((i * 310 - world.cameraX * 0.48) % (W + 240)) - 100;
    ctx.beginPath();
    ctx.moveTo(base, H);
    ctx.quadraticCurveTo(base + 20, H * 0.55, base + 8, H * 0.2);
    ctx.stroke();
    for (let j = 0; j < 6; j += 1) {
      const y = H * (0.22 + j * 0.08);
      ctx.beginPath();
      ctx.moveTo(base + 8, y);
      ctx.quadraticCurveTo(base + 70, y - 20, base + 118, y - 7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBridge() {
  const gy = groundY();
  ctx.save();
  ctx.translate(-world.cameraX, 0);
  ctx.fillStyle = "rgba(6, 7, 7, 0.92)";
  ctx.fillRect(-180, gy + 17, world.width + 360, 26);
  ctx.fillStyle = "rgba(40, 38, 34, 0.96)";
  ctx.fillRect(-140, gy - 1, world.width + 280, 25);
  ctx.fillStyle = "rgba(9, 10, 10, 0.92)";
  for (let x = -120; x < world.width + 120; x += 120) {
    ctx.fillRect(x, gy - 7 + Math.sin(x) * 2, 108, 12);
    ctx.fillRect(x + 14, gy + 32, 10, 138);
    ctx.fillRect(x + 82, gy + 28, 9, 112);
  }
  ctx.strokeStyle = "rgba(226, 218, 197, 0.16)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-100, gy);
  ctx.lineTo(world.width + 100, gy - 4);
  ctx.stroke();
  ctx.restore();
}

function drawHeroLike(x, y, facing, tint = 1, alpha = 1) {
  const sx = screenX(x);
  const sy = screenY(y);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(sx, sy);
  ctx.scale(facing, 1);

  ctx.fillStyle = `rgba(0, 0, 0, ${0.2 * alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 8, 52, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(13, 14, 14, ${0.92 * tint})`;
  ctx.lineWidth = 11;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-18, -46);
  ctx.quadraticCurveTo(-65, -76, -95, -58);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-16, -43);
  ctx.quadraticCurveTo(-70, -28, -104, -48);
  ctx.stroke();

  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.ellipse(0, -28, 23, 33, 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#d9c0a4";
  ctx.beginPath();
  ctx.ellipse(7, -68, 23, 21, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#090909";
  ctx.beginPath();
  ctx.ellipse(3, -79, 31, 21, -0.2, Math.PI * 0.95, Math.PI * 2.08);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-8, -79, 39, 13, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#171717";
  ctx.beginPath();
  ctx.arc(12, -70, 3, 0, Math.PI * 2);
  ctx.arc(24, -68, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#132f30";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(6, -18);
  ctx.lineTo(-22, 2);
  ctx.moveTo(12, -17);
  ctx.lineTo(42, 0);
  ctx.stroke();

  ctx.strokeStyle = "rgba(192, 255, 249, 0.94)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(20, -40);
  ctx.lineTo(96, -55);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(35, -43);
  ctx.lineTo(112, -57);
  ctx.stroke();
  ctx.restore();
}

function drawEnemy(enemy) {
  const sx = screenX(enemy.x);
  const sy = screenY(enemy.y);
  const scale = enemy.type === "brute" ? 1.35 : 1;
  const dir = player.x >= enemy.x ? 1 : -1;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(dir * scale, scale);
  ctx.globalAlpha = enemy.hit > 0 ? 0.78 : 1;
  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 8, 38, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#0a0b0b";
  ctx.lineWidth = 6;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-15 + i * 8, -66);
    ctx.lineTo(-34 + i * 15, -100 - Math.sin(i) * 13);
    ctx.stroke();
  }

  ctx.fillStyle = "#151818";
  ctx.beginPath();
  ctx.ellipse(0, -36, 24, 31, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#a9c9c4";
  ctx.beginPath();
  ctx.ellipse(0, -72, 21, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#dff";
  ctx.beginPath();
  ctx.arc(8, -73, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#48e3d9";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(5, -28);
  ctx.lineTo(58, -39);
  ctx.stroke();
  ctx.restore();

  const barW = enemy.type === "brute" ? 58 : 42;
  ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
  ctx.fillRect(sx - barW / 2, sy - 112 * scale, barW, 4);
  ctx.fillStyle = "#bb1018";
  ctx.fillRect(sx - barW / 2, sy - 112 * scale, barW * clamp(enemy.hp / enemy.maxHp, 0, 1), 4);
}

function drawSlash(effect) {
  const t = 1 - effect.life / effect.maxLife;
  const sx = screenX(effect.x);
  const sy = screenY(effect.y);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(effect.facing, 1);
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = "rgba(109, 255, 247, 0.95)";
  ctx.lineWidth = 8 - t * 5;
  ctx.shadowBlur = 18;
  ctx.shadowColor = "#6ffdf5";
  ctx.beginPath();
  ctx.arc(0, 0, 100, -0.75, 0.45);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(2, 0, 112, -0.65, 0.35);
  ctx.stroke();
  ctx.restore();
}

function drawEffects() {
  for (const effect of effects) {
    if (effect.type === "slash") drawSlash(effect);
    if (effect.type === "enemySlash") {
      const t = 1 - effect.life / effect.maxLife;
      ctx.save();
      ctx.translate(screenX(effect.x), screenY(effect.y));
      ctx.scale(effect.facing || 1, 1);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = "rgba(145, 18, 20, 0.86)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 72, -0.5, 0.6);
      ctx.stroke();
      ctx.restore();
    }
    if (effect.type === "ring") {
      const t = 1 - effect.life / effect.maxLife;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = "rgba(103, 253, 244, 0.8)";
      ctx.lineWidth = 7 * (1 - t);
      ctx.beginPath();
      ctx.ellipse(screenX(effect.x), screenY(effect.y), 70 + t * 115, 20 + t * 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (effect.type === "afterimage") {
      drawHeroLike(effect.x - effect.facing * 80 * (1 - effect.life / effect.maxLife), effect.y, effect.facing, 0.5, effect.life / effect.maxLife * 0.42);
    }
    if (effect.type === "ultimate") {
      const t = 1 - effect.life / effect.maxLife;
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - t);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.shadowBlur = 28;
      ctx.shadowColor = "#6efbf3";
      ctx.lineWidth = 18 * (1 - t) + 3;
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        const y = screenY(effect.y) - 85 + i * 42;
        ctx.moveTo(screenX(effect.x) - 360, y + Math.sin(t * 5 + i) * 24);
        ctx.bezierCurveTo(screenX(effect.x) - 120, y - 65, screenX(effect.x) + 120, y + 60, screenX(effect.x) + 360, y - 18);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  for (const p of projectiles) {
    ctx.save();
    ctx.translate(screenX(p.x), screenY(p.y));
    ctx.scale(Math.sign(p.vx), 1);
    ctx.globalAlpha = clamp(p.life / 0.85, 0, 1);
    ctx.strokeStyle = "rgba(100, 254, 246, 0.94)";
    ctx.shadowBlur = 18;
    ctx.shadowColor = "#60fbf3";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 22, -0.18, 0.2, Math.PI * 1.62);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles() {
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(screenX(p.x), p.y, p.r * (1 + (1 - a) * 1.8), p.r * 0.72, rand(-0.2, 0.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawTexts() {
  for (const text of texts) {
    const alpha = clamp(text.life / text.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${text.size}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#111";
    ctx.fillText(text.text, screenX(text.x) + 3, screenY(text.y) + 3);
    ctx.fillStyle = text.color;
    ctx.fillText(text.text, screenX(text.x), screenY(text.y));
    ctx.restore();
  }
}

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const shakeX = world.shake ? rand(-world.shake, world.shake) : 0;
  const shakeY = world.shake ? rand(-world.shake, world.shake) : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawBackground();
  drawBridge();
  drawParticles();
  enemies.forEach((enemy) => {
    if (enemy.alive) drawEnemy(enemy);
  });
  drawEffects();
  if (player.deadTimer <= 0 || Math.sin(world.time * 20) > -0.15) {
    drawHeroLike(player.x, player.y, player.facing, 1, player.invuln > 0 ? 0.72 : 1);
  }
  drawTexts();
  ctx.restore();
}

function updateHud() {
  const hpRatio = clamp(player.hp / player.maxHp, 0, 1);
  const qiRatio = clamp(player.qi / player.maxQi, 0, 1);
  ui.hpFill.style.transform = `scaleX(${hpRatio})`;
  ui.qiFill.style.transform = `scaleX(${qiRatio})`;
  ui.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
  ui.qiText.textContent = `${Math.floor(player.qi)} / ${player.maxQi}`;
  ui.souls.textContent = String(world.souls);
  ui.progress.textContent = `${Math.round(world.progress * 100)}%`;
  ui.mapDot.style.left = `${clamp(world.progress, 0.12, 0.9) * 100}%`;
  ui.mapDot.style.top = `${45 + Math.sin(world.progress * Math.PI * 2) * 13}%`;

  ui.comboBox.classList.toggle("live", player.combo > 2);
  ui.comboCount.textContent = String(player.combo);
  ui.comboBonus.textContent = `伤害 +${Math.min(45, Math.round(player.combo * 1.2))}%`;

  ui.charges.innerHTML = "";
  const chargeCount = Math.floor(player.qi / 25);
  for (let i = 0; i < Math.min(6, chargeCount); i += 1) {
    ui.charges.appendChild(document.createElement("i"));
  }

  ui.slots.forEach((slot) => {
    const action = slot.dataset.action;
    slot.classList.toggle("cooling", cooldowns[action] > 0);
  });
}

function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  updateHud();
  requestAnimationFrame(frame);
}

function bindInputs() {
  window.addEventListener("keydown", (event) => {
    if (!input.held.has(event.code)) input.pressed.add(event.code);
    input.held.add(event.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }
  });

  window.addEventListener("keyup", (event) => {
    input.held.delete(event.code);
  });

  for (const slot of ui.slots) {
    const action = slot.dataset.action;
    slot.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      input.pressed.add(action);
      input.held.add(action);
    });
    slot.addEventListener("pointerup", () => input.held.delete(action));
    slot.addEventListener("pointerleave", () => input.held.delete(action));
  }

  canvas.addEventListener("pointerdown", () => {
    input.pressed.add("attack");
  });
}

resize();
seedWave();
bindInputs();
window.addEventListener("resize", resize);
requestAnimationFrame(frame);
