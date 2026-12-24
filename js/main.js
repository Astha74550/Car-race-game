/**
 * NEON TRAFFIC DODGER — Main Game Controller
 * Orchestrates canvas rendering, requestAnimationFrame loop, state transitions,
 * coins, near-miss combos, shield absorption, Garage/Shop modal, particle effects,
 * screen shake, HUD updates, keyboard/touch input, and localStorage persistence.
 */

import { SoundManager } from './audio.js';
import { findCarCollision, findCoinCollisions, findFuelCollisions } from './collision.js';
import { Player, MAX_FUEL, drawCarSprite } from './player.js';
import { CARS, UPGRADES, ShopManager } from './shop.js';
import { TrafficManager } from './traffic.js';

const STATE = {
  START: 'START',
  PLAYING: 'PLAYING',
  GAMEOVER: 'GAMEOVER',
};

const HIGH_SCORE_KEY = 'neonTrafficDodger_highScore';
const LANE_COUNT = 4;
const MAX_PARTICLES = 260;
const BASE_SCROLL_SPEED = 450;
const NITRO_SPEED_MULTIPLIER = 1.68;
const BASE_POINTS_PER_SEC = 12;
const FUEL_BONUS_POINTS = 50;
const FUEL_BONUS_COINS = 5;
const NEAR_MISS_POINTS = 15;
const NEAR_MISS_COINS = 2;

class NeonTrafficGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');

    this.dom = {
      hud: document.getElementById('hud'),
      hudScore: document.getElementById('hudScore'),
      hudHighScore: document.getElementById('hudHighScore'),
      hudCoins: document.getElementById('hudCoins'),
      hudMultiplier: document.getElementById('hudMultiplier'),
      multiplierBadge: document.getElementById('multiplierBadge'),
      hudSpeed: document.getElementById('hudSpeed'),
      hudLevel: document.getElementById('hudLevel'),
      hudShields: document.getElementById('hudShields'),
      hudFuelText: document.getElementById('hudFuelText'),
      fuelFill: document.getElementById('fuelFill'),
      fuelProgress: document.getElementById('fuelProgress'),
      comboToast: document.getElementById('comboToast'),
      startScreen: document.getElementById('startScreen'),
      startBestBadge: document.getElementById('startBestBadge'),
      startHighScore: document.getElementById('startHighScore'),
      startCoins: document.getElementById('startCoins'),
      playBtn: document.getElementById('playBtn'),
      garageBtnStart: document.getElementById('garageBtnStart'),
      gameOverScreen: document.getElementById('gameOverScreen'),
      newRecordBanner: document.getElementById('newRecordBanner'),
      finalScore: document.getElementById('finalScore'),
      finalHighScore: document.getElementById('finalHighScore'),
      finalRunCoins: document.getElementById('finalRunCoins'),
      finalLevel: document.getElementById('finalLevel'),
      finalFuels: document.getElementById('finalFuels'),
      finalNearMisses: document.getElementById('finalNearMisses'),
      restartBtn: document.getElementById('restartBtn'),
      garageBtnGameOver: document.getElementById('garageBtnGameOver'),
      garageScreen: document.getElementById('garageScreen'),
      garageCoins: document.getElementById('garageCoins'),
      garageCloseBtn: document.getElementById('garageCloseBtn'),
      tabCars: document.getElementById('tabCars'),
      tabUpgrades: document.getElementById('tabUpgrades'),
      carsPanel: document.getElementById('carsPanel'),
      upgradesPanel: document.getElementById('upgradesPanel'),
      carsGrid: document.getElementById('carsGrid'),
      upgradesGrid: document.getElementById('upgradesGrid'),
      garageFeedback: document.getElementById('garageFeedback'),
      muteBtn: document.getElementById('muteBtn'),
      muteBtnOverlay: document.getElementById('muteBtnOverlay'),
      iconSoundOn: document.getElementById('iconSoundOn'),
      iconSoundOff: document.getElementById('iconSoundOff'),
      iconSoundOnOverlay: document.getElementById('iconSoundOnOverlay'),
      iconSoundOffOverlay: document.getElementById('iconSoundOffOverlay'),
      touchControls: document.getElementById('touchControls'),
      btnLeft: document.getElementById('btnLeft'),
      btnRight: document.getElementById('btnRight'),
      btnNitro: document.getElementById('btnNitro'),
    };

    this.audio = new SoundManager();
    this.shop = new ShopManager();
    this.activeStats = this.shop.getActiveStats();

    this.state = STATE.START;
    this.garageOpen = false;
    this.activeTab = 'cars';
    this.feedbackTimer = 0;

    this.highScore = this._loadHighScore();
    this.score = 0;
    this.lastLevel = 0;
    this.fuelsCollected = 0;
    this.runCoins = 0;
    this.nearMissCount = 0;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.coinStreak = 0;
    this.coinStreakTimer = 0;
    this.newRecordEarned = false;

    this.viewWidth = window.innerWidth;
    this.viewHeight = window.innerHeight;
    this.dpr = 1;
    this.road = this._computeRoadGeometry();

    this.player = new Player(this.road, this.activeStats.car);
    this.player.applyLoadout(this.activeStats);
    this.traffic = new TrafficManager(this.road);

    this.roadOffset = 0;
    this.elapsedTime = 0;
    this.lastTimestamp = 0;
    this.rafId = 0;

    this.keyNitroHeld = false;
    this.touchNitroHeld = false;

    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.speedLines = this._createSpeedLines(30);
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.flashColor = '#ffffff';
    this.gameOverRevealTimer = 0;
    this.currentKmh = 160;

    this._hudCache = {
      score: -1,
      highScore: -1,
      coins: -1,
      mult: '',
      speed: -1,
      level: -1,
      shields: -1,
      fuelPct: -1,
      fuelNitro: false,
      nitro: false,
    };

    this.isTouchCapable =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    this._handleResize();
    this._bindEvents();
    this._syncMuteUI();
    this._syncWalletUI();
    this._syncStartHighScore();
    this._showState(STATE.START);

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _loadHighScore() {
    try {
      const raw = localStorage.getItem(HIGH_SCORE_KEY);
      const parsed = Number.parseInt(raw || '0', 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  _saveHighScore(value) {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(value)));
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  _computeRoadGeometry() {
    const w = this.viewWidth;
    const h = this.viewHeight;
    const isNarrow = w < 640;
    const maxRoadWidth = isNarrow ? w - 24 : Math.min(560, w * 0.68);
    const minRoadWidth = Math.min(w - 16, 260);
    const roadWidth = Math.max(minRoadWidth, maxRoadWidth);
    const roadX = (w - roadWidth) * 0.5;
    const bottomInset = this._shouldShowTouchControls() ? 94 : 26;

    return {
      x: roadX,
      width: roadWidth,
      height: h,
      laneCount: LANE_COUNT,
      laneWidth: roadWidth / LANE_COUNT,
      bottomInset,
    };
  }

  _shouldShowTouchControls() {
    return this.isTouchCapable || this.viewWidth <= 768;
  }

  _createSpeedLines(count) {
    const lines = [];
    for (let i = 0; i < count; i++) {
      lines.push({
        side: i % 2 === 0 ? -1 : 1,
        offsetRatio: Math.random(),
        y: Math.random(),
        length: 45 + Math.random() * 120,
        speed: 1.5 + Math.random() * 1.7,
        alpha: 0.18 + Math.random() * 0.35,
        color: i % 3 === 0 ? '#ff9900' : '#00f3ff',
      });
    }
    return lines;
  }

  _handleResize() {
    this.viewWidth = window.innerWidth;
    this.viewHeight = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.viewWidth * this.dpr);
    this.canvas.height = Math.floor(this.viewHeight * this.dpr);
    this.canvas.style.width = `${this.viewWidth}px`;
    this.canvas.style.height = `${this.viewHeight}px`;

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.road = this._computeRoadGeometry();
    this.player.resize(this.road, false);
    this.traffic.resize(this.road);

    if (this.state === STATE.PLAYING && !this.garageOpen) {
      this.dom.touchControls.classList.toggle('hidden', !this._shouldShowTouchControls());
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._handleResize());

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keyNitroHeld = false;
        this.touchNitroHeld = false;
        this.audio.stopNitroHum();
      } else {
        this.lastTimestamp = performance.now();
      }
    });

    window.addEventListener('blur', () => {
      this.keyNitroHeld = false;
      this.touchNitroHeld = false;
      this.audio.stopNitroHum();
    });

    window.addEventListener(
      'keydown',
      (e) => {
        const code = e.code;

        if (
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'Space'
        ) {
          e.preventDefault();
        }

        this.audio.unlock();

        if (code === 'Escape' && this.garageOpen) {
          this.closeGarage();
          return;
        }

        if (code === 'KeyM' && !e.repeat) {
          this.audio.toggleMute();
          this._syncMuteUI();
          return;
        }

        if (this.garageOpen) return;

        if (this.state === STATE.START) {
          if ((code === 'Enter' || code === 'Space') && !e.repeat) {
            this.startGame();
          }
          return;
        }

        if (this.state === STATE.GAMEOVER) {
          if ((code === 'KeyR' || code === 'Enter') && !e.repeat) {
            this.startGame();
          }
          return;
        }

        if (!e.repeat) {
          if (code === 'ArrowLeft' || code === 'KeyA') {
            this._steer(-1);
          } else if (code === 'ArrowRight' || code === 'KeyD') {
            this._steer(1);
          } else if (code === 'KeyR') {
            this.startGame();
          }
        }

        if (code === 'Space') {
          this.keyNitroHeld = true;
        }
      },
      { passive: false }
    );

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.keyNitroHeld = false;
      }
    });

    // Main CTA buttons
    this.dom.playBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.startGame();
    });
    this.dom.restartBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.startGame();
    });

    // Garage buttons & tabs
    this.dom.garageBtnStart.addEventListener('click', () => {
      this.audio.unlock();
      this.openGarage();
    });
    this.dom.garageBtnGameOver.addEventListener('click', () => {
      this.audio.unlock();
      this.openGarage();
    });
    this.dom.garageCloseBtn.addEventListener('click', () => this.closeGarage());
    this.dom.garageScreen.addEventListener('click', (e) => {
      if (e.target === this.dom.garageScreen) this.closeGarage();
    });

    this.dom.tabCars.addEventListener('click', () => this._switchGarageTab('cars'));
    this.dom.tabUpgrades.addEventListener('click', () => this._switchGarageTab('upgrades'));

    // Mute toggles
    const handleMuteClick = () => {
      this.audio.unlock();
      this.audio.toggleMute();
      this._syncMuteUI();
    };
    this.dom.muteBtn.addEventListener('click', handleMuteClick);
    this.dom.muteBtnOverlay.addEventListener('click', handleMuteClick);

    // Touch steering
    const bindSteerBtn = (btn, dir) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        btn.classList.add('active');
        this._steer(dir);
      });
      const clearActive = () => btn.classList.remove('active');
      btn.addEventListener('pointerup', clearActive);
      btn.addEventListener('pointercancel', clearActive);
      btn.addEventListener('pointerleave', clearActive);
    };
    bindSteerBtn(this.dom.btnLeft, -1);
    bindSteerBtn(this.dom.btnRight, 1);

    // Touch nitro hold
    this.dom.btnNitro.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.audio.unlock();
      this.touchNitroHeld = true;
      this.dom.btnNitro.classList.add('active');
    });
    const releaseNitro = () => {
      this.touchNitroHeld = false;
      this.dom.btnNitro.classList.remove('active');
    };
    this.dom.btnNitro.addEventListener('pointerup', releaseNitro);
    this.dom.btnNitro.addEventListener('pointercancel', releaseNitro);
    this.dom.btnNitro.addEventListener('pointerleave', releaseNitro);
    this.dom.touchControls.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _steer(direction) {
    if (this.state !== STATE.PLAYING || this.garageOpen) return;
    if (this.player.switchLane(direction, this.road)) {
      this.audio.playLaneSwitch(direction);
    }
  }

  _syncMuteUI() {
    const muted = this.audio.isMuted();
    this.dom.muteBtn.classList.toggle('muted', muted);
    this.dom.muteBtnOverlay.classList.toggle('muted', muted);

    this.dom.iconSoundOn.classList.toggle('hidden', muted);
    this.dom.iconSoundOff.classList.toggle('hidden', !muted);
    this.dom.iconSoundOnOverlay.classList.toggle('hidden', muted);
    this.dom.iconSoundOffOverlay.classList.toggle('hidden', !muted);
  }

  _syncWalletUI() {
    const coins = String(this.shop.getCoins());
    this.dom.startCoins.textContent = coins;
    this.dom.garageCoins.textContent = coins;
    this.dom.hudCoins.textContent = coins;
  }

  _syncStartHighScore() {
    if (this.highScore > 0) {
      this.dom.startHighScore.textContent = String(this.highScore);
      this.dom.startBestBadge.classList.remove('hidden');
    } else {
      this.dom.startBestBadge.classList.add('hidden');
    }
  }

  _showState(nextState) {
    this.state = nextState;

    this.dom.startScreen.classList.toggle('hidden', nextState !== STATE.START);
    this.dom.hud.classList.toggle('hidden', nextState !== STATE.PLAYING);
    this.dom.muteBtnOverlay.classList.toggle('hidden', nextState === STATE.PLAYING);
    this.dom.gameOverScreen.classList.toggle('hidden', nextState !== STATE.GAMEOVER);
    this.dom.touchControls.classList.toggle(
      'hidden',
      nextState !== STATE.PLAYING || !this._shouldShowTouchControls() || this.garageOpen
    );
  }

  /* ---------- Garage / Shop UI ---------- */

  openGarage() {
    this.garageOpen = true;
    this._syncWalletUI();
    this._renderGarageCars();
    this._renderGarageUpgrades();
    this.dom.garageFeedback.textContent = '';
    this.dom.garageFeedback.classList.remove('error');
    this.dom.garageScreen.classList.remove('hidden');
  }

  closeGarage() {
    this.garageOpen = false;
    this.dom.garageScreen.classList.add('hidden');
    this.activeStats = this.shop.getActiveStats();
    this.player.applyLoadout(this.activeStats);
    this._syncWalletUI();
  }

  _switchGarageTab(tab) {
    this.activeTab = tab;
    const isCars = tab === 'cars';
    this.dom.tabCars.classList.toggle('active', isCars);
    this.dom.tabCars.setAttribute('aria-selected', String(isCars));
    this.dom.tabUpgrades.classList.toggle('active', !isCars);
    this.dom.tabUpgrades.setAttribute('aria-selected', String(!isCars));
    this.dom.carsPanel.classList.toggle('hidden', !isCars);
    this.dom.upgradesPanel.classList.toggle('hidden', isCars);
    this.dom.garageFeedback.textContent = '';
  }

  _showGarageFeedback(text, isError = false) {
    this.dom.garageFeedback.textContent = text;
    this.dom.garageFeedback.classList.toggle('error', isError);
    this.feedbackTimer = 2.0;
  }

  _renderGarageCars() {
    const grid = this.dom.carsGrid;
    grid.innerHTML = '';
    const selectedId = this.shop.getSelectedCar().id;
    const wallet = this.shop.getCoins();

    for (const car of CARS) {
      const unlocked = this.shop.isCarUnlocked(car.id);
      const equipped = selectedId === car.id;
      const canAfford = wallet >= car.price;

      const card = document.createElement('div');
      card.className = `car-card${equipped ? ' equipped' : ''}`;

      const preview = document.createElement('canvas');
      preview.className = 'car-preview-canvas';
      preview.width = 144;
      preview.height = 212;
      const pCtx = preview.getContext('2d');
      drawCarSprite(pCtx, 72, 108, 72, 132, car, {
        nitroActive: equipped,
        time: this.elapsedTime,
        showHeadlightBeams: false,
      });

      const name = document.createElement('div');
      name.className = 'car-name';
      name.style.color = car.primary;
      name.textContent = car.name;

      const tag = document.createElement('div');
      tag.className = 'car-tagline';
      tag.textContent = car.tagline;

      const stats = document.createElement('div');
      stats.className = 'car-stats-row';
      stats.textContent = `SPD +${Math.round(car.speedBonus * 100)}% • HND +${Math.round(car.handlingBonus * 100)}%`;

      const btn = document.createElement('button');
      btn.type = 'button';

      if (equipped) {
        btn.className = 'shop-action-btn equipped';
        btn.textContent = 'EQUIPPED';
        btn.disabled = true;
      } else if (unlocked) {
        btn.className = 'shop-action-btn equip';
        btn.textContent = 'EQUIP';
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.shop.buyOrEquipCar(car.id);
          this.activeStats = this.shop.getActiveStats();
          this.player.applyLoadout(this.activeStats);
          this.audio.playLaneSwitch(1);
          this._showGarageFeedback(`${car.name} equipped!`);
          this._renderGarageCars();
        });
      } else {
        btn.className = `shop-action-btn ${canAfford ? 'buy' : 'locked'}`;
        btn.innerHTML = `<span class="coin-dot" aria-hidden="true"></span> ${car.price}`;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          const res = this.shop.buyOrEquipCar(car.id);
          if (res.ok) {
            this.activeStats = this.shop.getActiveStats();
            this.player.applyLoadout(this.activeStats);
            this.audio.playPurchase();
            this._syncWalletUI();
            this._showGarageFeedback(`Unlocked & equipped ${car.name}!`);
            this._renderGarageCars();
            this._renderGarageUpgrades();
          } else {
            this.audio.playError();
            this._showGarageFeedback(`Need ${car.price - this.shop.getCoins()} more coins!`, true);
          }
        });
      }

      card.append(preview, name, tag, stats, btn);
      grid.appendChild(card);
    }
  }

  _renderGarageUpgrades() {
    const grid = this.dom.upgradesGrid;
    grid.innerHTML = '';
    const wallet = this.shop.getCoins();

    for (const def of UPGRADES) {
      const level = this.shop.getUpgradeLevel(def.id);
      const cost = this.shop.getUpgradeCost(def.id);
      const isMax = cost === null;
      const canAfford = !isMax && wallet >= cost;

      const card = document.createElement('div');
      card.className = 'upgrade-card';

      const icon = document.createElement('div');
      icon.className = 'upgrade-icon';
      icon.style.borderColor = def.color;
      icon.textContent = def.icon;

      const info = document.createElement('div');
      info.className = 'upgrade-info';

      const titleRow = document.createElement('div');
      titleRow.className = 'upgrade-title-row';

      const name = document.createElement('span');
      name.className = 'upgrade-name';
      name.textContent = def.name;

      const effect = document.createElement('span');
      effect.className = 'upgrade-effect';
      effect.style.color = def.color;
      effect.textContent = def.getEffectLabel(level);

      titleRow.append(name, effect);

      const desc = document.createElement('div');
      desc.className = 'upgrade-desc';
      desc.textContent = def.description;

      const pips = document.createElement('div');
      pips.className = 'level-pips';
      for (let i = 0; i < def.maxLevel; i++) {
        const pip = document.createElement('span');
        pip.className = `level-pip${i < level ? ' filled' : ''}`;
        if (i < level) {
          pip.style.background = def.color;
          pip.style.boxShadow = `0 0 8px ${def.color}`;
        }
        pips.appendChild(pip);
      }

      info.append(titleRow, desc, pips);

      const btn = document.createElement('button');
      btn.type = 'button';
      if (isMax) {
        btn.className = 'shop-action-btn equipped';
        btn.textContent = 'MAX';
        btn.disabled = true;
      } else {
        btn.className = `shop-action-btn ${canAfford ? 'buy' : 'locked'}`;
        btn.innerHTML = `<span class="coin-dot" aria-hidden="true"></span> ${cost}`;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          const res = this.shop.buyUpgrade(def.id);
          if (res.ok) {
            this.activeStats = this.shop.getActiveStats();
            this.player.applyLoadout(this.activeStats);
            this.audio.playPurchase();
            this._syncWalletUI();
            this._showGarageFeedback(`${def.name} upgraded to Lv.${res.level}!`);
            this._renderGarageUpgrades();
            this._renderGarageCars();
          } else {
            this.audio.playError();
            this._showGarageFeedback(`Need ${cost - this.shop.getCoins()} more coins!`, true);
          }
        });
      }

      card.append(icon, info, btn);
      grid.appendChild(card);
    }
  }

  /* ---------- Gameplay Lifecycle ---------- */

  startGame() {
    this.garageOpen = false;
    this.dom.garageScreen.classList.add('hidden');
    this.activeStats = this.shop.getActiveStats();

    this.score = 0;
    this.lastLevel = 0;
    this.fuelsCollected = 0;
    this.runCoins = 0;
    this.nearMissCount = 0;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.coinStreak = 0;
    this.coinStreakTimer = 0;
    this.newRecordEarned = false;

    this.keyNitroHeld = false;
    this.touchNitroHeld = false;
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.gameOverRevealTimer = 0;
    this.dom.comboToast.classList.add('hidden');

    this.road = this._computeRoadGeometry();
    this.player.reset(this.road, this.activeStats);
    this.traffic.reset();
    this.audio.stopNitroHum();

    this._hudCache.score = -1;
    this._hudCache.highScore = -1;
    this._hudCache.coins = -1;
    this._hudCache.mult = '';
    this._hudCache.speed = -1;
    this._hudCache.level = -1;
    this._hudCache.shields = -1;
    this._hudCache.fuelPct = -1;
    this._hudCache.fuelNitro = false;
    this._hudCache.nitro = false;

    this._showState(STATE.PLAYING);
    this._updateHUD();
  }

  _awardCoins(amount) {
    this.runCoins += amount;
    this.shop.addCoins(amount);
  }

  _handleShieldHit(enemy) {
    const impactX = (this.player.x + enemy.x) * 0.5;
    const impactY = (this.player.y + enemy.y) * 0.5;

    this.audio.playShieldBreak();
    this.shockwaves.push({
      x: this.player.x,
      y: this.player.y,
      radius: 16,
      maxRadius: 145,
      life: 0,
      maxLife: 0.45,
      color: '#39ff14',
    });

    for (let i = 0; i < 38; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 340;
      this._pushParticle({
        x: impactX,
        y: impactY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.8 + Math.random() * 5,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.35,
        color: i % 3 === 0 ? '#00f3ff' : '#39ff14',
        glow: true,
      });
    }

    // Blast the colliding enemy aside cleanly so it can't double-hit
    const idx = this.traffic.enemies.indexOf(enemy);
    if (idx !== -1) this.traffic.enemies.splice(idx, 1);

    this.shakeTime = 0.32;
    this.shakeIntensity = 12;
    this.flashColor = '#39ff14';
    this.flashAlpha = 0.34;
    this._spawnPopup(this.player.x, this.player.y - 45, 'SHIELD SAVED!', '#39ff14');
  }

  _triggerCrash(enemy) {
    if (this.state !== STATE.PLAYING) return;

    this.player.alive = false;
    this.player.nitroActive = false;
    this.keyNitroHeld = false;
    this.touchNitroHeld = false;
    this.dom.comboToast.classList.add('hidden');
    this.audio.playCrash();

    const finalIntScore = Math.floor(this.score);
    if (finalIntScore > this.highScore) {
      this.highScore = finalIntScore;
      this.newRecordEarned = true;
      this._saveHighScore(this.highScore);
    }

    const impactX = (this.player.x + enemy.x) * 0.5;
    const impactY = (this.player.y + enemy.y) * 0.5;

    this._spawnCrashBurst(impactX, impactY, enemy.style.primary);
    this.shakeTime = 0.55;
    this.shakeIntensity = 18;
    this.flashColor = '#ffffff';
    this.flashAlpha = 0.6;
    this.gameOverRevealTimer = 0.55;

    this.dom.finalScore.textContent = String(finalIntScore);
    this.dom.finalHighScore.textContent = String(this.highScore);
    this.dom.finalRunCoins.textContent = String(this.runCoins);
    this.dom.finalLevel.textContent = String(Math.floor(finalIntScore / 100) + 1);
    this.dom.finalFuels.textContent = String(this.fuelsCollected);
    this.dom.finalNearMisses.textContent = String(this.nearMissCount);
    this.dom.newRecordBanner.classList.toggle('hidden', !this.newRecordEarned);
    this._syncStartHighScore();
    this._syncWalletUI();

    this.state = STATE.GAMEOVER;
    this.dom.touchControls.classList.add('hidden');
  }

  _loop(timestamp) {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this._update(dt);
    this._render();

    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _update(dt) {
    this.elapsedTime += dt;

    if (this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0 && this.dom.garageFeedback.textContent) {
        this.dom.garageFeedback.textContent = '';
      }
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.1);
    }

    if (this.state === STATE.START) {
      const demoScroll = BASE_SCROLL_SPEED * 0.78 * this.activeStats.speedMult;
      this.roadOffset = (this.roadOffset + demoScroll * dt) % 88;
      this.player.update(dt, this.road, false, (x, y, isNitro, c1, c2) =>
        this._spawnExhaust(x, y, isNitro, c1, c2)
      );
      this.traffic.updateDemo(dt, this.road, demoScroll);
      this._updateParticles(dt);
      this._updateSpeedLines(dt, 0.3);
      return;
    }

    if (this.state === STATE.GAMEOVER) {
      const coastScroll = BASE_SCROLL_SPEED * 0.14;
      this.roadOffset = (this.roadOffset + coastScroll * dt) % 88;
      this._updateParticles(dt);
      this._updateShockwaves(dt);
      this._updatePopups(dt);

      if (this.gameOverRevealTimer > 0) {
        this.gameOverRevealTimer -= dt;
        if (this.gameOverRevealTimer <= 0) {
          this._showState(STATE.GAMEOVER);
        }
      }
      return;
    }

    // PLAYING state
    if (this.coinStreakTimer > 0) {
      this.coinStreakTimer -= dt;
      if (this.coinStreakTimer <= 0) this.coinStreak = 0;
    }
    if (this.nearMissComboTimer > 0) {
      this.nearMissComboTimer -= dt;
      if (this.nearMissComboTimer <= 0) {
        this.nearMissCombo = 0;
        this.dom.comboToast.classList.add('hidden');
      }
    }

    const diff = this.traffic.getDifficulty(this.score);
    const nitroRequested = this.keyNitroHeld || this.touchNitroHeld;

    const { nitroJustStarted } = this.player.update(
      dt,
      this.road,
      nitroRequested,
      (x, y, isNitro, c1, c2) => this._spawnExhaust(x, y, isNitro, c1, c2)
    );

    if (nitroJustStarted) {
      this.audio.playNitroStart();
      this.shakeTime = Math.max(this.shakeTime, 0.12);
      this.shakeIntensity = Math.max(this.shakeIntensity, 4);
    }
    this.audio.updateNitroHum(this.player.nitroActive);

    const speedMultiplier = (this.player.nitroActive ? NITRO_SPEED_MULTIPLIER : 1.0) * this.activeStats.speedMult;
    const scoreMultiplier = this.player.nitroActive ? 2 : 1;
    const roadScrollSpeed = (BASE_SCROLL_SPEED + diff.enemySpeedBoost) * speedMultiplier;
    this.currentKmh = Math.round(roadScrollSpeed * 0.36);

    this.roadOffset = (this.roadOffset + roadScrollSpeed * dt) % 88;
    this.score += BASE_POINTS_PER_SEC * scoreMultiplier * this.activeStats.speedMult * (1 + diff.level * 0.08) * dt;

    // Tier-up every 100 points
    const currentLevel = Math.floor(this.score / 100);
    if (currentLevel > this.lastLevel) {
      this.lastLevel = currentLevel;
      this.audio.playLevelUp();
      this._spawnPopup(
        this.road.x + this.road.width * 0.5,
        this.road.height * 0.28,
        `TIER ${currentLevel + 1}`,
        '#ff9900'
      );
    }

    this.traffic.update(
      dt,
      this.road,
      roadScrollSpeed,
      this.score,
      this.player,
      this.activeStats.magnetRadius
    );

    // Golden coin collection (doubles during Nitro!)
    const coinIndices = findCoinCollisions(this.player, this.traffic.coins);
    for (let i = coinIndices.length - 1; i >= 0; i--) {
      const idx = coinIndices[i];
      const coin = this.traffic.coins[idx];
      this.traffic.coins.splice(idx, 1);

      const coinGain = this.player.nitroActive ? 2 : 1;
      this._awardCoins(coinGain);
      this.score += coinGain * 4;
      this.audio.playCoinPickup(this.coinStreak);
      this.coinStreak = Math.min(8, this.coinStreak + 1);
      this.coinStreakTimer = 0.7;

      this._spawnCoinBurst(coin.x, coin.y);
      this._spawnPopup(coin.x, coin.y - 10, `+${coinGain}`, '#ffd700');
    }

    // Green fuel orb collection
    const fuelIndices = findFuelCollisions(this.player, this.traffic.fuels);
    for (let i = fuelIndices.length - 1; i >= 0; i--) {
      const idx = fuelIndices[i];
      const orb = this.traffic.fuels[idx];
      this.traffic.fuels.splice(idx, 1);

      this.player.addFuel(this.activeStats.fuelRefill);
      this.score += FUEL_BONUS_POINTS;
      this._awardCoins(FUEL_BONUS_COINS);
      this.fuelsCollected += 1;
      this.audio.playFuelPickup();
      this._spawnFuelBurst(orb.x, orb.y);
      this._spawnPopup(orb.x, orb.y - 12, `+${FUEL_BONUS_POINTS} FUEL`, '#39ff14');
    }

    // Car-to-car collision check (with Shield absorption!)
    const hitEnemy = findCarCollision(this.player, this.traffic.enemies);
    if (hitEnemy) {
      if (this.player.invulnTimer > 0) {
        // Currently invulnerable after shield break
      } else if (this.player.consumeShield()) {
        this._handleShieldHit(hitEnemy);
      } else {
        this._triggerCrash(hitEnemy);
        return;
      }
    }

    // Adrenaline Near-Miss check (passing tightly beside an enemy car)
    this._checkNearMisses(scoreMultiplier);

    this._updateParticles(dt);
    this._updateShockwaves(dt);
    this._updatePopups(dt);
    this._updateSpeedLines(dt, this.player.nitroActive ? 1.0 : 0.35 + Math.min(0.45, diff.level * 0.05));
    this._updateHUD();
  }

  _checkNearMisses(scoreMultiplier) {
    const p = this.player;
    const laneNearDist = this.road.laneWidth * 1.18;

    for (const enemy of this.traffic.enemies) {
      if (enemy.nearMissed) continue;
      // Trigger right as enemy front clears player center vertically
      if (enemy.y > p.y + p.height * 0.35 && enemy.y < p.y + p.height * 1.25) {
        const dx = Math.abs(enemy.x - p.x);
        if (dx > p.width * 0.6 && dx <= laneNearDist) {
          enemy.nearMissed = true;
          this.nearMissCount += 1;
          this.nearMissCombo += 1;
          this.nearMissComboTimer = 2.6;

          const pts = NEAR_MISS_POINTS * scoreMultiplier;
          const bonusCoins = this.nearMissCombo >= 3 ? NEAR_MISS_COINS + 1 : NEAR_MISS_COINS;
          this.score += pts;
          this._awardCoins(bonusCoins);
          this.audio.playNearMiss(this.nearMissCombo);

          const midX = (p.x + enemy.x) * 0.5;
          this._spawnPopup(midX, p.y - 26, `CLOSE! +${pts}`, '#00f3ff');
          this._spawnCoinBurst(midX, p.y);

          this.dom.comboToast.textContent = `NEAR MISS ×${this.nearMissCombo}  +${bonusCoins} COINS`;
          this.dom.comboToast.classList.remove('hidden');
        }
      }
    }
  }

  _updateHUD() {
    const scoreInt = Math.floor(this.score);
    const liveHigh = Math.max(this.highScore, scoreInt);
    const coinsNow = this.shop.getCoins();
    const multText = this.player.nitroActive ? '2×' : '1×';
    const level = Math.floor(scoreInt / 100) + 1;
    const fuelPct = Math.round((this.player.fuel / MAX_FUEL) * 100);

    if (scoreInt !== this._hudCache.score) {
      this._hudCache.score = scoreInt;
      this.dom.hudScore.textContent = String(scoreInt);
    }
    if (liveHigh !== this._hudCache.highScore) {
      this._hudCache.highScore = liveHigh;
      this.dom.hudHighScore.textContent = String(liveHigh);
    }
    if (coinsNow !== this._hudCache.coins) {
      this._hudCache.coins = coinsNow;
      this.dom.hudCoins.textContent = String(coinsNow);
    }
    if (multText !== this._hudCache.mult || this.player.nitroActive !== this._hudCache.nitro) {
      this._hudCache.mult = multText;
      this._hudCache.nitro = this.player.nitroActive;
      this.dom.hudMultiplier.textContent = multText;
      this.dom.multiplierBadge.classList.toggle('nitro-active', this.player.nitroActive);
    }
    if (this.currentKmh !== this._hudCache.speed) {
      this._hudCache.speed = this.currentKmh;
      this.dom.hudSpeed.textContent = String(this.currentKmh);
    }
    if (level !== this._hudCache.level) {
      this._hudCache.level = level;
      this.dom.hudLevel.textContent = String(level);
    }
    if (this.player.shieldCharges !== this._hudCache.shields) {
      this._hudCache.shields = this.player.shieldCharges;
      const container = this.dom.hudShields;
      container.innerHTML = '';
      if (this.player.shieldCharges > 0) {
        container.classList.remove('hidden');
        for (let i = 0; i < this.player.shieldCharges; i++) {
          const pip = document.createElement('span');
          pip.className = 'shield-pip';
          container.appendChild(pip);
        }
      } else {
        container.classList.add('hidden');
      }
    }
    if (fuelPct !== this._hudCache.fuelPct || this.player.nitroActive !== this._hudCache.fuelNitro) {
      this._hudCache.fuelPct = fuelPct;
      this._hudCache.fuelNitro = this.player.nitroActive;
      this.dom.hudFuelText.textContent = `${fuelPct}%`;
      this.dom.fuelFill.style.width = `${fuelPct}%`;
      this.dom.fuelProgress.setAttribute('aria-valuenow', String(fuelPct));
      this.dom.fuelFill.classList.toggle('low', fuelPct <= 25 && !this.player.nitroActive);
      this.dom.fuelFill.classList.toggle('burning', this.player.nitroActive);
    }
  }

  /* ---------- Particles & Juice ---------- */

  _pushParticle(p) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  _spawnExhaust(x, y, isNitro, primary = '#00f3ff', flameEnd = '#ff9900') {
    const spread = isNitro ? 58 : 28;
    const speedY = isNitro ? 270 + Math.random() * 190 : 120 + Math.random() * 90;
    const color = isNitro
      ? Math.random() < 0.34
        ? '#ffffff'
        : Math.random() < 0.72
          ? primary
          : flameEnd
      : Math.random() < 0.25
        ? '#d8fcff'
        : primary;

    this._pushParticle({
      x: x + (Math.random() - 0.5) * 6,
      y,
      vx: (Math.random() - 0.5) * spread,
      vy: speedY,
      size: isNitro ? 3.2 + Math.random() * 3.8 : 2.2 + Math.random() * 2.4,
      life: 0,
      maxLife: isNitro ? 0.26 + Math.random() * 0.16 : 0.22 + Math.random() * 0.14,
      color,
      glow: true,
    });
  }

  _spawnCoinBurst(x, y) {
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
      const speed = 55 + Math.random() * 155;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.2 + Math.random() * 3.2,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.2,
        color: i % 3 === 0 ? '#ffffff' : '#ffd700',
        glow: true,
      });
    }
  }

  _spawnFuelBurst(x, y) {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: 92,
      life: 0,
      maxLife: 0.42,
      color: '#39ff14',
    });

    for (let i = 0; i < 26; i++) {
      const angle = (Math.PI * 2 * i) / 26 + (Math.random() - 0.5) * 0.25;
      const speed = 75 + Math.random() * 210;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.5 + Math.random() * 4.2,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.26,
        color: i % 4 === 0 ? '#ffffff' : '#39ff14',
        glow: true,
      });
    }
  }

  _spawnCrashBurst(x, y, enemyColor) {
    this.shockwaves.push({
      x,
      y,
      radius: 14,
      maxRadius: 185,
      life: 0,
      maxLife: 0.58,
      color: '#ffffff',
    });
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: 140,
      life: 0,
      maxLife: 0.46,
      color: enemyColor,
    });

    const palette = [this.activeStats.car.primary, enemyColor, '#ff9900', '#ffffff'];
    for (let i = 0; i < 68; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 460;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.5 + Math.random() * 6.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.55,
        color: palette[i % palette.length],
        glow: true,
      });
    }
  }

  _spawnPopup(x, y, text, color) {
    this.popups.push({ x, y, text, color, life: 0, maxLife: 0.92 });
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.8 * dt;
      p.vy *= 1 - 1.1 * dt;
    }
  }

  _updateShockwaves(dt) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      s.radius = s.maxRadius * (1 - Math.pow(1 - t, 3));
    }
  }

  _updatePopups(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      pop.y -= 52 * dt;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
      }
    }
  }

  _updateSpeedLines(dt, intensity) {
    for (const line of this.speedLines) {
      line.y += line.speed * (0.65 + intensity * 1.55) * dt;
      if (line.y > 1.2) {
        line.y = -0.2;
        line.offsetRatio = Math.random();
      }
    }
  }

  /* ---------- Rendering ---------- */

  _render() {
    const ctx = this.ctx;
    const w = this.viewWidth;
    const h = this.viewHeight;

    ctx.save();

    if (this.shakeTime > 0) {
      const power = this.shakeIntensity * (this.shakeTime / 0.55);
      ctx.translate((Math.random() - 0.5) * power * 2, (Math.random() - 0.5) * power * 2);
    }

    ctx.fillStyle = '#0b0c10';
    ctx.fillRect(-30, -30, w + 60, h + 60);

    this._drawSideAtmosphere(ctx, w, h);
    this._drawHighway(ctx);
    this._drawSpeedLines(ctx);

    this.traffic.draw(ctx, this.elapsedTime);
    this._drawParticles(ctx);
    this.player.draw(ctx, this.elapsedTime);
    this._drawShockwaves(ctx);
    this._drawPopups(ctx);

    if (this.flashAlpha > 0) {
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  _drawSideAtmosphere(ctx, w, h) {
    const road = this.road;
    const gridSpacing = 44;

    ctx.save();
    ctx.strokeStyle = this.player.nitroActive
      ? 'rgba(0, 243, 255, 0.16)'
      : 'rgba(0, 243, 255, 0.068)';
    ctx.lineWidth = 1;

    const yOffset = this.roadOffset % gridSpacing;
    ctx.beginPath();
    for (let y = yOffset; y < h; y += gridSpacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(road.x, y);
      ctx.moveTo(road.x + road.width, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    ctx.beginPath();
    for (let x = road.x - gridSpacing; x > 0; x -= gridSpacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let x = road.x + road.width + gridSpacing; x < w; x += gridSpacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();

    const leftGlow = ctx.createLinearGradient(road.x - 110, 0, road.x, 0);
    leftGlow.addColorStop(0, 'rgba(0, 243, 255, 0)');
    leftGlow.addColorStop(1, 'rgba(0, 243, 255, 0.13)');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(Math.max(0, road.x - 110), 0, Math.min(110, road.x), h);

    const rightGlow = ctx.createLinearGradient(road.x + road.width, 0, road.x + road.width + 110, 0);
    rightGlow.addColorStop(0, 'rgba(255, 0, 127, 0.13)');
    rightGlow.addColorStop(1, 'rgba(255, 0, 127, 0)');
    ctx.fillStyle = rightGlow;
    ctx.fillRect(road.x + road.width, 0, 110, h);

    ctx.restore();
  }

  _drawHighway(ctx) {
    const road = this.road;
    const h = this.viewHeight;

    const asphaltGrad = ctx.createLinearGradient(road.x, 0, road.x + road.width, 0);
    asphaltGrad.addColorStop(0, '#0f131c');
    asphaltGrad.addColorStop(0.5, '#131722');
    asphaltGrad.addColorStop(1, '#0f131c');
    ctx.fillStyle = asphaltGrad;
    ctx.fillRect(road.x, 0, road.width, h);

    for (let i = 0; i < road.laneCount; i++) {
      if (i % 2 === 1) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
        ctx.fillRect(road.x + i * road.laneWidth, 0, road.laneWidth, h);
      }
    }

    if (this.state === STATE.PLAYING && this.player.alive) {
      const lx = road.x + this.player.lane * road.laneWidth;
      const laneGrad = ctx.createLinearGradient(0, h, 0, h * 0.45);
      laneGrad.addColorStop(
        0,
        this.player.nitroActive ? 'rgba(0, 243, 255, 0.14)' : 'rgba(0, 243, 255, 0.065)'
      );
      laneGrad.addColorStop(1, 'rgba(0, 243, 255, 0)');
      ctx.fillStyle = laneGrad;
      ctx.fillRect(lx, h * 0.45, road.laneWidth, h * 0.55);
    }

    ctx.save();
    ctx.strokeStyle = this.player.nitroActive
      ? 'rgba(0, 243, 255, 0.6)'
      : 'rgba(200, 232, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([42, 46]);
    ctx.lineDashOffset = -this.roadOffset;

    ctx.beginPath();
    for (let i = 1; i < road.laneCount; i++) {
      const x = road.x + i * road.laneWidth;
      ctx.moveTo(x, -88);
      ctx.lineTo(x, h + 88);
    }
    ctx.stroke();
    ctx.restore();

    const tickSpacing = 88;
    const tickOffset = this.roadOffset % tickSpacing;
    ctx.save();
    for (let y = tickOffset - tickSpacing; y < h + tickSpacing; y += tickSpacing) {
      ctx.fillStyle = 'rgba(0, 243, 255, 0.52)';
      ctx.fillRect(road.x - 10, y, 5, 30);

      ctx.fillStyle = 'rgba(255, 0, 127, 0.52)';
      ctx.fillRect(road.x + road.width + 5, y, 5, 30);
    }
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 4;

    ctx.strokeStyle = '#00f3ff';
    ctx.shadowColor = '#00f3ff';
    ctx.shadowBlur = this.player.nitroActive ? 26 : 16;
    ctx.beginPath();
    ctx.moveTo(road.x, 0);
    ctx.lineTo(road.x, h);
    ctx.stroke();

    ctx.strokeStyle = '#ff007f';
    ctx.shadowColor = '#ff007f';
    ctx.shadowBlur = this.player.nitroActive ? 26 : 16;
    ctx.beginPath();
    ctx.moveTo(road.x + road.width, 0);
    ctx.lineTo(road.x + road.width, h);
    ctx.stroke();

    ctx.restore();
  }

  _drawSpeedLines(ctx) {
    const road = this.road;
    const isNitro = this.player.nitroActive && this.state === STATE.PLAYING;
    const alphaScale = isNitro ? 1.0 : 0.3;

    ctx.save();
    ctx.lineCap = 'round';
    for (const line of this.speedLines) {
      const y = line.y * this.viewHeight;
      const x =
        line.side < 0
          ? road.x - 14 - line.offsetRatio * Math.max(40, road.x * 0.65)
          : road.x + road.width + 14 + line.offsetRatio * Math.max(40, (this.viewWidth - road.x - road.width) * 0.65);

      ctx.strokeStyle = isNitro ? line.color : '#00f3ff';
      ctx.globalAlpha = line.alpha * alphaScale;
      ctx.lineWidth = isNitro ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + line.length * (isNitro ? 1.4 : 0.7));
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawParticles(ctx) {
    for (const p of this.particles) {
      const lifeRatio = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, lifeRatio);
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + lifeRatio * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawShockwaves(ctx) {
    for (const s of this.shockwaves) {
      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 4 * alpha + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawPopups(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "900 17px 'Cascadia Code', 'Consolas', monospace";

    for (const pop of this.popups) {
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pop.color;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 12;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new NeonTrafficGame());
} else {
  new NeonTrafficGame();
}
