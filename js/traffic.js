/**
 * Traffic spawner, denser arcade pacing, enemy vehicles (magenta, orange, & rare purple speedsters),
 * glowing green fuel orbs, and spinning golden coin streams.
 *
 * Guarantees fairness: NEVER spawns an impassable 4-lane wall of traffic,
 * prevents overlapping cars, and keeps trailing cars from overtaking into a wall.
 */

const ENEMY_COLORS = [
  {
    name: 'magenta',
    primary: '#ff007f',
    bodyTop: '#3a0a24',
    bodyMid: '#590d35',
    bodyBot: '#240515',
    roof: '#2d081c',
    headlight: '#ffd1ea',
    widthScale: 0.57,
    heightRatio: 1.78,
  },
  {
    name: 'orange',
    primary: '#ff9900',
    bodyTop: '#3f2205',
    bodyMid: '#5e3408',
    bodyBot: '#261403',
    roof: '#301a05',
    headlight: '#fff0c2',
    widthScale: 0.61,
    heightRatio: 1.88,
  },
  {
    name: 'violet',
    primary: '#c84bff',
    bodyTop: '#260a3d',
    bodyMid: '#431168',
    bodyBot: '#160526',
    roof: '#200733',
    headlight: '#f0d6ff',
    widthScale: 0.53,
    heightRatio: 1.72,
  },
];

export class TrafficManager {
  constructor(road) {
    this.enemies = [];
    this.fuels = [];
    this.coins = [];
    this.spawnTimer = 0.45;
    this.fuelTimer = 4.2;
    this.coinTimer = 1.6;
    this.lastOpenLane = 1;
    this.resize(road);
  }

  resize(road) {
    this.laneCount = road.laneCount;
    for (const enemy of this.enemies) {
      const style = enemy.style;
      enemy.width = Math.min(road.laneWidth * style.widthScale, 64);
      enemy.height = enemy.width * style.heightRatio;
      enemy.x = road.x + road.laneWidth * (enemy.lane + 0.5);
    }
    for (const orb of this.fuels) {
      orb.radius = Math.max(13, Math.min(road.laneWidth * 0.19, 20));
      orb.x = road.x + road.laneWidth * (orb.lane + 0.5);
    }
    for (const coin of this.coins) {
      coin.radius = Math.max(10, Math.min(road.laneWidth * 0.145, 15));
      if (!coin.magnetized) {
        coin.x = road.x + road.laneWidth * (coin.lane + 0.5);
      }
    }
  }

  reset() {
    this.enemies = [];
    this.fuels = [];
    this.coins = [];
    this.spawnTimer = 0.4;
    this.fuelTimer = 3.8;
    this.coinTimer = 1.4;
    this.lastOpenLane = Math.floor(Math.random() * this.laneCount);
  }

  /**
   * Difficulty tier escalates every 100 points — punchier and denser from the very start!
   */
  getDifficulty(score) {
    const level = Math.floor(Math.max(0, score) / 100);
    const enemySpeedBoost = Math.min(level * 42, 420);
    // Denser, faster-paced waves right away (starts at 0.92s, ramps down to 0.36s!)
    const spawnInterval = Math.max(0.36, 0.92 - level * 0.068);
    // 3-car waves unlock early (Tier 2 / 100 pts) so dodging stays thrilling!
    const maxCarsPerWave = level >= 1 ? 3 : 2;
    return { level, enemySpeedBoost, spawnInterval, maxCarsPerWave };
  }

  _spawnWave(road, score, isDemo = false) {
    const { level, maxCarsPerWave } = this.getDifficulty(score);
    const maxAllowedInBand = this.laneCount - 1; // Always leave at least 1 lane completely open!
    const sampleH = Math.min(road.laneWidth * 0.6, 62) * 1.85;
    const spawnY = -sampleH * 0.72;

    const blockedBandLanes = new Set();
    const tightSpawnLanes = new Set();
    const minSameLaneClearance = sampleH * 1.75;

    for (const enemy of this.enemies) {
      if (enemy.y > spawnY - sampleH * 1.45 && enemy.y < spawnY + sampleH * 2.55) {
        blockedBandLanes.add(enemy.lane);
      }
      if (enemy.y < spawnY + minSameLaneClearance) {
        tightSpawnLanes.add(enemy.lane);
      }
    }

    const availableLanes = [];
    for (let lane = 0; lane < this.laneCount; lane++) {
      if (!tightSpawnLanes.has(lane)) {
        availableLanes.push(lane);
      }
    }
    if (availableLanes.length === 0) return;

    // Pick a guaranteed open escape lane so there is never an impossible wall
    let escapeLane = this.lastOpenLane;
    if (blockedBandLanes.has(escapeLane) || !availableLanes.includes(escapeLane)) {
      const candidateEscapes = availableLanes.filter((l) => !blockedBandLanes.has(l));
      escapeLane =
        candidateEscapes.length > 0
          ? candidateEscapes[Math.floor(Math.random() * candidateEscapes.length)]
          : availableLanes[Math.floor(Math.random() * availableLanes.length)];
    }

    // Denser, more exciting waves!
    let targetWaveCount = 2;
    if (isDemo) {
      targetWaveCount = Math.random() < 0.65 ? 2 : 1;
    } else {
      const roll = Math.random();
      if (maxCarsPerWave >= 3 && roll < Math.min(0.56, 0.24 + level * 0.05)) {
        targetWaveCount = 3;
      } else if (roll < Math.min(0.92, 0.74 + level * 0.03)) {
        targetWaveCount = 2;
      } else {
        targetWaveCount = 1;
      }
    }

    const remainingBudget = Math.max(0, maxAllowedInBand - blockedBandLanes.size);
    const waveCount = Math.min(targetWaveCount, remainingBudget);
    if (waveCount <= 0) return;

    const spawnCandidates = availableLanes.filter((l) => l !== escapeLane);
    shuffle(spawnCandidates);
    const chosenLanes = spawnCandidates.slice(0, waveCount);

    // Keep wave speeds cohesive so cars don't overtake and close the escape gap
    const baseRelativeSpeed = 95 + Math.random() * 65;

    for (const lane of chosenLanes) {
      // Magenta & orange primary traffic + occasional sleek violet speedsters at higher tiers
      let styleIdx = Math.random() < 0.5 ? 0 : 1;
      if (!isDemo && level >= 1 && Math.random() < Math.min(0.24, 0.08 + level * 0.03)) {
        styleIdx = 2;
      }
      const style = ENEMY_COLORS[styleIdx];
      const width = Math.min(road.laneWidth * style.widthScale, 64);
      const height = width * style.heightRatio;
      const laneJitterY = (Math.random() - 0.5) * height * 0.42;

      this.enemies.push({
        lane,
        x: road.x + road.laneWidth * (lane + 0.5),
        y: spawnY + laneJitterY,
        width,
        height,
        style,
        extraSpeed: baseRelativeSpeed + (styleIdx === 2 ? 18 : 0) + (Math.random() - 0.5) * 14,
        nearMissed: false,
      });
    }

    this.lastOpenLane = escapeLane;
  }

  _spawnFuelOrb(road) {
    const radius = Math.max(13, Math.min(road.laneWidth * 0.19, 20));
    const spawnY = -radius * 3.2;

    const lanes = [0, 1, 2, 3];
    shuffle(lanes);

    let chosenLane = -1;
    for (const lane of lanes) {
      let clear = true;
      for (const enemy of this.enemies) {
        if (enemy.lane === lane && Math.abs(enemy.y - spawnY) < enemy.height * 1.4) {
          clear = false;
          break;
        }
      }
      if (clear) {
        chosenLane = lane;
        break;
      }
    }
    if (chosenLane === -1) return false;

    this.fuels.push({
      lane: chosenLane,
      x: road.x + road.laneWidth * (chosenLane + 0.5),
      y: spawnY,
      radius,
      phase: Math.random() * Math.PI * 2,
    });
    return true;
  }

  /**
   * Spawn a juicy vertical stream of 3-5 spinning golden coins down a clear lane.
   */
  _spawnCoinStream(road) {
    const radius = Math.max(10, Math.min(road.laneWidth * 0.145, 15));
    const count = 3 + Math.floor(Math.random() * 3); // 3 to 5 coins
    const spacing = radius * 3.4;

    // Prefer the open escape lane or any clear lane so coins guide thrilling lines!
    const lanes = [this.lastOpenLane, 0, 1, 2, 3];
    const uniqueLanes = [...new Set(lanes)];
    let chosenLane = -1;

    for (const lane of uniqueLanes) {
      let clear = true;
      for (const enemy of this.enemies) {
        if (enemy.lane === lane && enemy.y < 140) {
          clear = false;
          break;
        }
      }
      if (clear) {
        chosenLane = lane;
        break;
      }
    }

    if (chosenLane === -1) return false;

    const cx = road.x + road.laneWidth * (chosenLane + 0.5);
    for (let i = 0; i < count; i++) {
      this.coins.push({
        lane: chosenLane,
        x: cx,
        y: -radius * 3 - i * spacing,
        radius,
        phase: i * 0.45 + Math.random() * 0.4,
        magnetized: false,
      });
    }
    return true;
  }

  update(dt, road, roadScrollSpeed, score, player, magnetRadius = 0) {
    const { enemySpeedBoost, spawnInterval } = this.getDifficulty(score);

    // Enemy spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnWave(road, score, false);
      this.spawnTimer = spawnInterval * (0.86 + Math.random() * 0.24);
    }

    // Periodic fuel orb spawning
    this.fuelTimer -= dt;
    if (this.fuelTimer <= 0) {
      const spawned = this._spawnFuelOrb(road);
      if (spawned) {
        const lowFuelBoost = player.fuel < 35 ? 0.72 : 1.0;
        this.fuelTimer = (4.2 + Math.random() * 2.0) * lowFuelBoost;
      } else {
        this.fuelTimer = 0.5;
      }
    }

    // Frequent golden coin streams!
    this.coinTimer -= dt;
    if (this.coinTimer <= 0) {
      const spawned = this._spawnCoinStream(road);
      this.coinTimer = spawned ? 2.1 + Math.random() * 1.4 : 0.4;
    }

    this._moveEnemies(dt, road, roadScrollSpeed, enemySpeedBoost);

    // Move fuel orbs
    for (let i = this.fuels.length - 1; i >= 0; i--) {
      const orb = this.fuels[i];
      orb.phase += dt * 4.8;
      orb.y += roadScrollSpeed * 0.72 * dt;
      if (orb.y - orb.radius * 2 > road.height) {
        this.fuels.splice(i, 1);
      }
    }

    // Move golden coins (with optional Coin Magnet upgrade pull!)
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.phase += dt * 6.2;

      if (magnetRadius > 0 && player.alive) {
        const dx = player.x - coin.x;
        const dy = player.y - coin.y;
        const dist = Math.hypot(dx, dy);
        if (dist < magnetRadius && dist > 1) {
          coin.magnetized = true;
          const pullSpeed = 520 + (magnetRadius - dist) * 2.6;
          coin.x += (dx / dist) * pullSpeed * dt;
          coin.y += (dy / dist) * pullSpeed * dt;
        } else {
          coin.y += roadScrollSpeed * 0.74 * dt;
        }
      } else {
        coin.y += roadScrollSpeed * 0.74 * dt;
      }

      if (coin.y - coin.radius * 2 > road.height + 40) {
        this.coins.splice(i, 1);
      }
    }
  }

  updateDemo(dt, road, roadScrollSpeed) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnWave(road, 0, true);
      this.spawnTimer = 0.95 + Math.random() * 0.35;
    }

    this.coinTimer -= dt;
    if (this.coinTimer <= 0) {
      this._spawnCoinStream(road);
      this.coinTimer = 3.2;
    }

    this._moveEnemies(dt, road, roadScrollSpeed * 0.85, 0);

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.phase += dt * 5.2;
      coin.y += roadScrollSpeed * 0.65 * dt;
      if (coin.y - coin.radius * 2 > road.height) {
        this.coins.splice(i, 1);
      }
    }
  }

  _moveEnemies(dt, road, roadScrollSpeed, enemySpeedBoost) {
    this.enemies.sort((a, b) => b.y - a.y);
    const laneLeadY = new Array(this.laneCount).fill(Infinity);
    const laneLeadSpeed = new Array(this.laneCount).fill(Infinity);

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      let speed = roadScrollSpeed * 0.56 + enemy.extraSpeed + enemySpeedBoost * 0.45;

      // Prevent faster trailing cars from overlapping cars ahead in the same lane
      const minGap = enemy.height * 1.4;
      const distAhead = laneLeadY[enemy.lane] - enemy.y;
      if (distAhead < minGap) {
        speed = Math.min(speed, laneLeadSpeed[enemy.lane]);
      }
      enemy.y += speed * dt;
      if (laneLeadY[enemy.lane] - enemy.y < minGap * 0.92) {
        enemy.y = laneLeadY[enemy.lane] - minGap * 0.92;
      }

      laneLeadY[enemy.lane] = enemy.y;
      laneLeadSpeed[enemy.lane] = speed;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (enemy.y - enemy.height > road.height + 30) {
        this.enemies.splice(i, 1);
      }
    }
  }

  draw(ctx, time) {
    // Coins & fuel orbs render beneath vehicles for clean readability
    for (const coin of this.coins) {
      this._drawCoin(ctx, coin);
    }
    for (const orb of this.fuels) {
      this._drawFuelOrb(ctx, orb, time);
    }
    for (const enemy of this.enemies) {
      this._drawEnemyCar(ctx, enemy);
    }
  }

  _drawCoin(ctx, coin) {
    const spinScaleX = 0.35 + Math.abs(Math.cos(coin.phase)) * 0.65;
    const r = coin.radius;

    ctx.save();
    ctx.translate(coin.x, coin.y);

    // Subtle outer halo
    ctx.shadowColor = '#ffd700';
    ctx.shadowBlur = 16;

    // 3D spinning gold disc effect
    ctx.scale(spinScaleX, 1);
    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#fff9cc');
    grad.addColorStop(0.45, '#ffd700');
    grad.addColorStop(1, '#b87400');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Inner stamped rim
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff1a8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp neon diamond core glyph
    if (spinScaleX > 0.55) {
      ctx.fillStyle = '#5c3400';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(r * 0.3, 0);
      ctx.lineTo(0, r * 0.42);
      ctx.lineTo(-r * 0.3, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  _drawFuelOrb(ctx, orb, time) {
    const pulse = 1 + Math.sin(orb.phase) * 0.14;
    const r = orb.radius * pulse;

    ctx.save();
    ctx.translate(orb.x, orb.y);

    ctx.strokeStyle = 'rgba(57, 255, 20, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(time * 2.6 + orb.phase);
    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([r * 0.55, r * 0.45]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = '#39ff14';
    ctx.shadowBlur = 22;
    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.12, 0, 0, r);
    grad.addColorStop(0, '#f2ffe8');
    grad.addColorStop(0.45, '#39ff14');
    grad.addColorStop(1, '#0e6d04');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#072404';
    ctx.beginPath();
    ctx.moveTo(r * 0.12, -r * 0.48);
    ctx.lineTo(-r * 0.26, r * 0.04);
    ctx.lineTo(r * 0.02, r * 0.04);
    ctx.lineTo(-r * 0.12, r * 0.48);
    ctx.lineTo(r * 0.26, -r * 0.04);
    ctx.lineTo(-r * 0.02, -r * 0.04);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _drawEnemyCar(ctx, enemy) {
    const w = enemy.width;
    const h = enemy.height;
    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const s = enemy.style;

    ctx.save();
    ctx.translate(enemy.x, enemy.y);

    // Headlight beams facing downward
    const beamGrad = ctx.createLinearGradient(0, halfH * 0.8, 0, halfH + h * 0.72);
    const beamColor =
      s.name === 'magenta'
        ? 'rgba(255, 0, 127, 0.24)'
        : s.name === 'violet'
          ? 'rgba(200, 75, 255, 0.26)'
          : 'rgba(255, 153, 0, 0.24)';
    beamGrad.addColorStop(0, beamColor);
    beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, halfH * 0.86);
    ctx.lineTo(-w * 0.62, halfH + h * 0.72);
    ctx.lineTo(w * 0.62, halfH + h * 0.72);
    ctx.lineTo(w * 0.34, halfH * 0.86);
    ctx.closePath();
    ctx.fill();

    // Tires
    ctx.fillStyle = '#07080d';
    const wheelW = w * 0.14;
    const wheelH = h * 0.2;
    roundRectPath(ctx, -halfW - 2, -halfH * 0.58, wheelW, wheelH, 3);
    ctx.fill();
    roundRectPath(ctx, halfW - wheelW + 2, -halfH * 0.58, wheelW, wheelH, 3);
    ctx.fill();
    roundRectPath(ctx, -halfW - 2, halfH * 0.22, wheelW, wheelH, 3);
    ctx.fill();
    roundRectPath(ctx, halfW - wheelW + 2, halfH * 0.22, wheelW, wheelH, 3);
    ctx.fill();

    // Neon glowing chassis
    const bodyGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
    bodyGrad.addColorStop(0, s.bodyBot);
    bodyGrad.addColorStop(0.5, s.bodyMid);
    bodyGrad.addColorStop(1, s.bodyTop);

    ctx.save();
    ctx.shadowColor = s.primary;
    ctx.shadowBlur = 14;
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = s.primary;
    ctx.lineWidth = 2.1;

    if (s.name === 'magenta' || s.name === 'violet') {
      ctx.beginPath();
      ctx.moveTo(-halfW * 0.68, -halfH * 0.94);
      ctx.lineTo(halfW * 0.68, -halfH * 0.94);
      ctx.lineTo(halfW * 0.95, -halfH * 0.5);
      ctx.lineTo(halfW * 0.88, halfH * 0.64);
      ctx.quadraticCurveTo(halfW * 0.68, halfH * 0.96, 0, halfH);
      ctx.quadraticCurveTo(-halfW * 0.68, halfH * 0.96, -halfW * 0.88, halfH * 0.64);
      ctx.lineTo(-halfW * 0.95, -halfH * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      roundRectPath(ctx, -halfW * 0.92, -halfH * 0.94, w * 0.92, h * 0.94, w * 0.22);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (s.name === 'orange') {
      ctx.fillStyle = 'rgba(255, 190, 80, 0.28)';
      ctx.fillRect(-w * 0.14, -halfH * 0.88, w * 0.08, h * 0.88);
      ctx.fillRect(w * 0.06, -halfH * 0.88, w * 0.08, h * 0.88);
    } else {
      ctx.strokeStyle = s.name === 'violet' ? 'rgba(225, 140, 255, 0.62)' : 'rgba(255, 110, 185, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -halfH * 0.72);
      ctx.lineTo(0, halfH * 0.84);
      ctx.stroke();
    }

    // Smoked glass canopy
    ctx.fillStyle = '#090b12';
    ctx.beginPath();
    ctx.moveTo(-w * 0.29, -halfH * 0.36);
    ctx.lineTo(w * 0.29, -halfH * 0.36);
    ctx.lineTo(w * 0.33, halfH * 0.26);
    ctx.lineTo(-w * 0.33, halfH * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = s.primary;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = s.roof;
    roundRectPath(ctx, -w * 0.21, -halfH * 0.2, w * 0.42, h * 0.17, 4);
    ctx.fill();

    // Rear spoiler bar
    ctx.fillStyle = '#120810';
    ctx.strokeStyle = s.primary;
    ctx.lineWidth = 1.3;
    roundRectPath(ctx, -halfW * 0.82, -halfH * 0.86, w * 0.82, h * 0.085, 2.5);
    ctx.fill();
    ctx.stroke();

    // Tail lights
    ctx.save();
    ctx.shadowColor = '#ff2244';
    ctx.shadowBlur = 7;
    ctx.fillStyle = '#ff3b5c';
    roundRectPath(ctx, -w * 0.36, -halfH * 0.92, w * 0.22, h * 0.04, 2);
    ctx.fill();
    roundRectPath(ctx, w * 0.14, -halfH * 0.92, w * 0.22, h * 0.04, 2);
    ctx.fill();
    ctx.restore();

    // Headlights facing player
    ctx.save();
    ctx.shadowColor = s.primary;
    ctx.shadowBlur = 10;
    ctx.fillStyle = s.headlight;
    roundRectPath(ctx, -w * 0.36, halfH * 0.84, w * 0.22, h * 0.055, 2);
    ctx.fill();
    roundRectPath(ctx, w * 0.14, halfH * 0.84, w * 0.22, h * 0.055, 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
