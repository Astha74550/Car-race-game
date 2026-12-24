/**
 * Player neon racing car controller, skin renderer, fuel/nitro meter, and shield bubble.
 * Also exports drawCarSprite() so the Garage can render exact live previews of every car.
 */

import { CARS } from './shop.js';

export const MAX_FUEL = 100;
export const FUEL_DRAIN_PER_SEC = 28;
export const MIN_FUEL_TO_IGNITE = 6;
export const FUEL_RESTORE_AMOUNT = 45;

export class Player {
  constructor(road, carConfig = CARS[0]) {
    this.laneCount = road.laneCount;
    this.lane = 1;
    this.targetX = 0;
    this.x = 0;
    this.y = 0;
    this.width = 48;
    this.height = 88;
    this.tilt = 0;
    this.fuel = MAX_FUEL;
    this.nitroActive = false;
    this.exhaustTimer = 0;
    this.alive = true;
    this.car = carConfig || CARS[0];
    this.handlingMult = 1;
    this.drainMult = 1;
    this.shieldCharges = 0;
    this.invulnTimer = 0;

    this.resize(road, true);
  }

  applyLoadout(stats) {
    this.car = stats.car || CARS[0];
    this.handlingMult = stats.handlingMult || 1;
    this.drainMult = stats.drainMult || 1;
  }

  resize(road, snapImmediately = false) {
    this.laneCount = road.laneCount;
    this.width = Math.min(road.laneWidth * 0.58, 62);
    this.height = this.width * 1.82;
    this.targetX = this._getLaneCenter(road, this.lane);
    this.y = road.height - Math.max(this.height * 0.95, road.bottomInset + this.height * 0.55);

    if (snapImmediately || !this.x) {
      this.x = this.targetX;
    } else {
      this.x = Math.max(
        road.x + this.width * 0.55,
        Math.min(road.x + road.width - this.width * 0.55, this.targetX)
      );
    }
  }

  _getLaneCenter(road, laneIndex) {
    return road.x + road.laneWidth * (laneIndex + 0.5);
  }

  reset(road, stats = null) {
    this.lane = 1;
    this.fuel = MAX_FUEL;
    this.nitroActive = false;
    this.tilt = 0;
    this.exhaustTimer = 0;
    this.alive = true;
    this.invulnTimer = 0;
    if (stats) {
      this.applyLoadout(stats);
      this.shieldCharges = stats.shieldCharges || 0;
    } else {
      this.shieldCharges = 0;
    }
    this.resize(road, true);
  }

  switchLane(delta, road) {
    if (!this.alive) return false;
    const nextLane = Math.max(0, Math.min(this.laneCount - 1, this.lane + delta));
    if (nextLane === this.lane) return false;

    this.lane = nextLane;
    this.targetX = this._getLaneCenter(road, this.lane);
    return true;
  }

  addFuel(amount = FUEL_RESTORE_AMOUNT) {
    this.fuel = Math.min(MAX_FUEL, this.fuel + amount);
  }

  consumeShield() {
    if (this.shieldCharges <= 0) return false;
    this.shieldCharges -= 1;
    this.invulnTimer = 1.6;
    return true;
  }

  update(dt, road, nitroRequested, emitExhaust) {
    this.targetX = this._getLaneCenter(road, this.lane);

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    // Frame-rate-independent lane interpolation boosted by car handling stat
    const baseFollow = this.nitroActive ? 17.5 : 14.5;
    const followSpeed = baseFollow * this.handlingMult;
    const blend = 1 - Math.exp(-followSpeed * dt);
    const prevX = this.x;
    this.x += (this.targetX - this.x) * blend;

    // Velocity-driven chassis bank angle
    const dx = this.x - prevX;
    const desiredTilt = Math.max(-0.24, Math.min(0.24, (dx / Math.max(dt, 0.001)) * 0.00028));
    this.tilt += (desiredTilt - this.tilt) * (1 - Math.exp(-16 * dt));

    // Nitro boost activation & upgraded fuel drain
    const wasNitro = this.nitroActive;
    if (this.alive && nitroRequested) {
      if (wasNitro ? this.fuel > 0 : this.fuel >= MIN_FUEL_TO_IGNITE) {
        this.nitroActive = true;
        this.fuel = Math.max(0, this.fuel - FUEL_DRAIN_PER_SEC * this.drainMult * dt);
        if (this.fuel === 0) {
          this.nitroActive = false;
        }
      } else {
        this.nitroActive = false;
      }
    } else {
      this.nitroActive = false;
    }

    // Emit twin exhaust sparks colored to match the equipped car
    if (this.alive && typeof emitExhaust === 'function') {
      const interval = this.nitroActive ? 0.015 : 0.036;
      this.exhaustTimer += dt;
      while (this.exhaustTimer >= interval) {
        this.exhaustTimer -= interval;
        const pipeOffset = this.width * 0.22;
        const tailY = this.y + this.height * 0.49;

        emitExhaust(this.x - pipeOffset, tailY, this.nitroActive, this.car.primary, this.car.flameEnd);
        emitExhaust(this.x + pipeOffset, tailY, this.nitroActive, this.car.primary, this.car.flameEnd);
      }
    }

    return {
      nitroJustStarted: !wasNitro && this.nitroActive,
    };
  }

  draw(ctx, time) {
    if (!this.alive) return;

    // Brief blink after shield break invulnerability
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      this._drawWithOverlays(ctx, time);
      ctx.restore();
      return;
    }
    this._drawWithOverlays(ctx, time);
  }

  _drawWithOverlays(ctx, time) {
    drawCarSprite(ctx, this.x, this.y, this.width, this.height, this.car, {
      tilt: this.tilt,
      nitroActive: this.nitroActive,
      time,
      showHeadlightBeams: true,
    });

    // Active energy shield bubble
    if (this.shieldCharges > 0) {
      const r = this.height * 0.62;
      const pulse = 1 + Math.sin(time * 6) * 0.04;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.strokeStyle = '#39ff14';
      ctx.shadowColor = '#39ff14';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.55 + Math.sin(time * 8) * 0.15;
      ctx.beginPath();
      ctx.ellipse(0, 0, this.width * 0.84 * pulse, r * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Secondary inner ring when multiple shield charges are stacked
      if (this.shieldCharges > 1) {
        ctx.strokeStyle = '#00f3ff';
        ctx.shadowColor = '#00f3ff';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([12, 10]);
        ctx.rotate(time * 1.4);
        ctx.beginPath();
        ctx.ellipse(0, 0, this.width * 0.96, r * 1.08, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/**
 * Shared procedural Canvas car sprite renderer used both on the highway and in Garage previews.
 */
export function drawCarSprite(ctx, x, y, w, h, car, opts = {}) {
  const { tilt = 0, nitroActive = false, time = 0, showHeadlightBeams = false } = opts;
  const halfW = w * 0.5;
  const halfH = h * 0.5;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // 1. Headlight beams onto asphalt
  if (showHeadlightBeams) {
    const beamLen = nitroActive ? h * 2.55 : h * 1.95;
    const beamGrad = ctx.createLinearGradient(0, -halfH, 0, -halfH - beamLen);
    beamGrad.addColorStop(0, hexToRgba(car.primary, nitroActive ? 0.34 : 0.21));
    beamGrad.addColorStop(1, hexToRgba(car.primary, 0));
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.32, -halfH * 0.88);
    ctx.lineTo(-w * 0.9, -halfH - beamLen);
    ctx.lineTo(w * 0.9, -halfH - beamLen);
    ctx.lineTo(w * 0.32, -halfH * 0.88);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Twin afterburner flames during nitro
  if (nitroActive) {
    const flicker = 0.82 + Math.sin(time * 58) * 0.18 + Math.random() * 0.18;
    const flameLen = h * 0.72 * flicker;
    [-w * 0.22, w * 0.22].forEach((px) => {
      const fGrad = ctx.createLinearGradient(px, halfH * 0.92, px, halfH * 0.92 + flameLen);
      fGrad.addColorStop(0, '#ffffff');
      fGrad.addColorStop(0.28, car.primary);
      fGrad.addColorStop(0.76, car.flameEnd);
      fGrad.addColorStop(1, 'rgba(255, 153, 0, 0)');

      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(px - w * 0.088, halfH * 0.9);
      ctx.lineTo(px, halfH * 0.9 + flameLen);
      ctx.lineTo(px + w * 0.088, halfH * 0.9);
      ctx.closePath();
      ctx.fill();
    });
  }

  // 3. Underglow aura
  ctx.save();
  ctx.shadowColor = car.primary;
  ctx.shadowBlur = nitroActive ? 28 : 18;
  ctx.fillStyle = hexToRgba(car.primary, 0.2);
  roundRectPath(ctx, -halfW * 1.02, -halfH * 0.94, w * 1.04, h * 0.92, w * 0.24);
  ctx.fill();
  ctx.restore();

  // 4. Low-profile tires
  ctx.fillStyle = '#07090f';
  const wheelW = w * 0.14;
  const wheelH = h * 0.21;
  roundRectPath(ctx, -halfW - 2, -halfH * 0.62, wheelW, wheelH, 3);
  ctx.fill();
  roundRectPath(ctx, halfW - wheelW + 2, -halfH * 0.62, wheelW, wheelH, 3);
  ctx.fill();
  roundRectPath(ctx, -halfW - 2, halfH * 0.24, wheelW, wheelH, 3);
  ctx.fill();
  roundRectPath(ctx, halfW - wheelW + 2, halfH * 0.24, wheelW, wheelH, 3);
  ctx.fill();

  // 5. Unique chassis silhouette per unlockable car
  const bodyGrad = ctx.createLinearGradient(-halfW, -halfH, halfW, halfH);
  bodyGrad.addColorStop(0, car.bodyTop);
  bodyGrad.addColorStop(0.5, car.bodyMid);
  bodyGrad.addColorStop(1, car.bodyBot);

  ctx.save();
  ctx.shadowColor = car.primary;
  ctx.shadowBlur = nitroActive ? 24 : 14;
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = car.primary;
  ctx.lineWidth = 2.2;

  if (car.shape === 'stealth') {
    // Sharp delta stealth interceptor (Crimson Phantom)
    ctx.beginPath();
    ctx.moveTo(0, -halfH * 1.02);
    ctx.lineTo(halfW * 0.52, -halfH * 0.62);
    ctx.lineTo(halfW * 0.98, halfH * 0.3);
    ctx.lineTo(halfW * 0.86, halfH * 0.92);
    ctx.lineTo(halfW * 0.35, halfH * 0.86);
    ctx.lineTo(0, halfH * 0.96);
    ctx.lineTo(-halfW * 0.35, halfH * 0.86);
    ctx.lineTo(-halfW * 0.86, halfH * 0.92);
    ctx.lineTo(-halfW * 0.98, halfH * 0.3);
    ctx.lineTo(-halfW * 0.52, -halfH * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (car.shape === 'muscle') {
    // Broad sculpted muscle GT (Solar Viper)
    roundRectPath(ctx, -halfW * 0.94, -halfH * 0.96, w * 0.94, h * 0.96, w * 0.22);
    ctx.fill();
    ctx.stroke();
  } else if (car.shape === 'prototype') {
    // Futuristic split-wing prototype (Apex Nova)
    ctx.beginPath();
    ctx.moveTo(0, -halfH * 1.04);
    ctx.quadraticCurveTo(halfW * 0.36, -halfH * 0.85, halfW * 0.52, -halfH * 0.45);
    ctx.lineTo(halfW * 1.02, -halfH * 0.12);
    ctx.lineTo(halfW * 0.98, halfH * 0.7);
    ctx.lineTo(halfW * 0.68, halfH * 0.98);
    ctx.lineTo(-halfW * 0.68, halfH * 0.98);
    ctx.lineTo(-halfW * 0.98, halfH * 0.7);
    ctx.lineTo(-halfW * 1.02, -halfH * 0.12);
    ctx.lineTo(-halfW * 0.52, -halfH * 0.45);
    ctx.quadraticCurveTo(-halfW * 0.36, -halfH * 0.85, 0, -halfH * 1.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Classic sleek hypercar (Cyan Pulse)
    ctx.beginPath();
    ctx.moveTo(0, -halfH);
    ctx.quadraticCurveTo(halfW * 0.68, -halfH * 0.96, halfW * 0.88, -halfH * 0.56);
    ctx.lineTo(halfW * 0.96, halfH * 0.54);
    ctx.quadraticCurveTo(halfW * 0.94, halfH * 0.92, halfW * 0.66, halfH * 0.94);
    ctx.lineTo(-halfW * 0.66, halfH * 0.94);
    ctx.quadraticCurveTo(-halfW * 0.94, halfH * 0.92, -halfW * 0.96, halfH * 0.54);
    ctx.lineTo(-halfW * 0.88, -halfH * 0.56);
    ctx.quadraticCurveTo(-halfW * 0.68, -halfH * 0.96, 0, -halfH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 6. Signature racing stripes / hood veins
  if (car.shape === 'muscle') {
    ctx.fillStyle = hexToRgba(car.accent, 0.45);
    ctx.fillRect(-w * 0.16, -halfH * 0.9, w * 0.09, h * 0.9);
    ctx.fillRect(w * 0.07, -halfH * 0.9, w * 0.09, h * 0.9);
  } else if (car.shape === 'prototype') {
    ctx.strokeStyle = car.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -halfH * 0.9);
    ctx.lineTo(0, halfH * 0.85);
    ctx.moveTo(-halfW * 0.72, halfH * 0.02);
    ctx.lineTo(halfW * 0.72, halfH * 0.02);
    ctx.stroke();
  } else {
    ctx.strokeStyle = nitroActive ? '#ffffff' : hexToRgba(car.primary, 0.78);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-w * 0.14, -halfH * 0.78);
    ctx.lineTo(-w * 0.19, -halfH * 0.25);
    ctx.moveTo(w * 0.14, -halfH * 0.78);
    ctx.lineTo(w * 0.19, -halfH * 0.25);
    ctx.stroke();
  }

  // 7. Recessed glass cockpit canopy
  const glassGrad = ctx.createLinearGradient(0, -halfH * 0.28, 0, halfH * 0.42);
  glassGrad.addColorStop(0, car.primary);
  glassGrad.addColorStop(0.2, car.bodyTop);
  glassGrad.addColorStop(0.76, '#060c12');
  glassGrad.addColorStop(1, car.bodyMid);

  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -halfH * 0.22);
  ctx.quadraticCurveTo(0, -halfH * 0.38, w * 0.3, -halfH * 0.22);
  ctx.lineTo(w * 0.26, halfH * 0.34);
  ctx.quadraticCurveTo(0, halfH * 0.42, -w * 0.26, halfH * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hexToRgba(car.accent, 0.52);
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Roof panel
  ctx.fillStyle = car.roof;
  roundRectPath(ctx, -w * 0.18, -halfH * 0.02, w * 0.36, h * 0.16, 4);
  ctx.fill();

  // 8. Rear neon wing spoiler
  ctx.save();
  ctx.shadowColor = nitroActive ? car.flameEnd : car.primary;
  ctx.shadowBlur = 10;
  ctx.fillStyle = car.bodyBot;
  ctx.strokeStyle = nitroActive ? car.flameEnd : car.accent;
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -halfW * 0.9, halfH * 0.66, w * 0.9, h * 0.1, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 9. Twin front headlights
  ctx.save();
  ctx.shadowColor = '#f0ffff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#f5ffff';
  roundRectPath(ctx, -w * 0.33, -halfH * 0.87, w * 0.19, h * 0.055, 2);
  ctx.fill();
  roundRectPath(ctx, w * 0.14, -halfH * 0.87, w * 0.19, h * 0.055, 2);
  ctx.fill();
  ctx.restore();

  // 10. Rear LED tail light bar
  ctx.save();
  ctx.shadowColor = nitroActive ? '#ff9900' : car.tailColor;
  ctx.shadowBlur = 10;
  ctx.fillStyle = nitroActive ? '#ffcc66' : car.tailColor;
  roundRectPath(ctx, -w * 0.35, halfH * 0.86, w * 0.7, h * 0.04, 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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
