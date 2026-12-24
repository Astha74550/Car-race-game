/**
 * Coins wallet, unlockable neon cars, performance upgrades, and localStorage persistence.
 */

const PROGRESS_STORAGE_KEY = 'neonTrafficDodger_progress_v1';

export const CARS = [
  {
    id: 'cyan_pulse',
    name: 'Cyan Pulse',
    tagline: 'Balanced Street Racer',
    price: 0,
    shape: 'hyper',
    primary: '#00f3ff',
    secondary: '#0c3f4d',
    accent: '#a8fcff',
    bodyTop: '#072a36',
    bodyMid: '#0c3f4d',
    bodyBot: '#051c24',
    roof: '#09222c',
    tailColor: '#ff2f8f',
    flameEnd: '#ff9900',
    speedBonus: 0,
    handlingBonus: 0,
    nitroBonus: 0,
  },
  {
    id: 'crimson_phantom',
    name: 'Crimson Phantom',
    tagline: 'Razor Stealth Interceptor',
    price: 100,
    shape: 'stealth',
    primary: '#ff007f',
    secondary: '#4d0a2c',
    accent: '#ff8ec6',
    bodyTop: '#31061c',
    bodyMid: '#590d35',
    bodyBot: '#1d0310',
    roof: '#29071a',
    tailColor: '#00f3ff',
    flameEnd: '#ff007f',
    speedBonus: 0.08,
    handlingBonus: 0.14,
    nitroBonus: 0.06,
  },
  {
    id: 'solar_viper',
    name: 'Solar Viper',
    tagline: 'Twin-Stripe Muscle GT',
    price: 250,
    shape: 'muscle',
    primary: '#ff9900',
    secondary: '#522c06',
    accent: '#ffe066',
    bodyTop: '#3d1f04',
    bodyMid: '#643508',
    bodyBot: '#211002',
    roof: '#2c1704',
    tailColor: '#ff2a3c',
    flameEnd: '#fff066',
    speedBonus: 0.16,
    handlingBonus: 0.1,
    nitroBonus: 0.18,
  },
  {
    id: 'apex_nova',
    name: 'Apex Nova',
    tagline: 'Split-Wing Plasma Prototype',
    price: 450,
    shape: 'prototype',
    primary: '#39ff14',
    secondary: '#0b4420',
    accent: '#00f3ff',
    bodyTop: '#082914',
    bodyMid: '#0f4722',
    bodyBot: '#04170a',
    roof: '#092d1c',
    tailColor: '#00f3ff',
    flameEnd: '#39ff14',
    speedBonus: 0.24,
    handlingBonus: 0.22,
    nitroBonus: 0.26,
  },
];

export const UPGRADES = [
  {
    id: 'speed',
    name: 'Top Speed',
    icon: '⚡',
    color: '#00f3ff',
    description: '+8% highway pace & score rate per level',
    costs: [40, 90, 160, 260],
    maxLevel: 4,
    getEffectLabel: (lvl) => `+${lvl * 8}%`,
  },
  {
    id: 'nitro',
    name: 'Nitro Tank',
    icon: '🔥',
    color: '#ff9900',
    description: 'Slower fuel drain & stronger orb refill',
    costs: [45, 95, 170, 270],
    maxLevel: 4,
    getEffectLabel: (lvl) => `${Math.round((1 + lvl * 0.18) * 100)}% cap`,
  },
  {
    id: 'magnet',
    name: 'Coin Magnet',
    icon: '🧲',
    color: '#ffd700',
    description: 'Pulls nearby coins right into your lane',
    costs: [50, 110, 190, 300],
    maxLevel: 4,
    getEffectLabel: (lvl) => (lvl === 0 ? 'OFF' : `${75 + lvl * 42}px`),
  },
  {
    id: 'shield',
    name: 'Energy Shield',
    icon: '🛡',
    color: '#39ff14',
    description: 'Absorbs crashes at the start of each run',
    costs: [80, 180, 320],
    maxLevel: 3,
    getEffectLabel: (lvl) => (lvl === 0 ? '0 hits' : `${lvl} hit${lvl > 1 ? 's' : ''}`),
  },
];

export class ShopManager {
  constructor() {
    this.progress = this._load();
  }

  _defaultProgress() {
    return {
      coins: 0,
      selectedCarId: 'cyan_pulse',
      unlockedCars: ['cyan_pulse'],
      upgrades: {
        speed: 0,
        nitro: 0,
        magnet: 0,
        shield: 0,
      },
    };
  }

  _load() {
    const base = this._defaultProgress();
    try {
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);

      const coins = Number.isFinite(parsed.coins) && parsed.coins >= 0 ? Math.floor(parsed.coins) : 0;
      const validIds = new Set(CARS.map((c) => c.id));
      const unlockedCars = Array.isArray(parsed.unlockedCars)
        ? [...new Set(['cyan_pulse', ...parsed.unlockedCars.filter((id) => validIds.has(id))])]
        : ['cyan_pulse'];
      const selectedCarId =
        validIds.has(parsed.selectedCarId) && unlockedCars.includes(parsed.selectedCarId)
          ? parsed.selectedCarId
          : 'cyan_pulse';

      const upgrades = { ...base.upgrades };
      if (parsed.upgrades && typeof parsed.upgrades === 'object') {
        for (const def of UPGRADES) {
          const val = Number.parseInt(parsed.upgrades[def.id], 10);
          if (Number.isFinite(val)) {
            upgrades[def.id] = Math.max(0, Math.min(def.maxLevel, val));
          }
        }
      }

      return { coins, selectedCarId, unlockedCars, upgrades };
    } catch {
      return base;
    }
  }

  _save() {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      // Storage may be unavailable in restricted contexts.
    }
  }

  getCoins() {
    return this.progress.coins;
  }

  addCoins(amount) {
    const safe = Math.max(0, Math.floor(amount));
    if (safe === 0) return this.progress.coins;
    this.progress.coins += safe;
    this._save();
    return this.progress.coins;
  }

  getSelectedCar() {
    return CARS.find((c) => c.id === this.progress.selectedCarId) || CARS[0];
  }

  isCarUnlocked(carId) {
    return this.progress.unlockedCars.includes(carId);
  }

  buyOrEquipCar(carId) {
    const car = CARS.find((c) => c.id === carId);
    if (!car) return { ok: false, reason: 'missing' };

    if (this.isCarUnlocked(carId)) {
      this.progress.selectedCarId = carId;
      this._save();
      return { ok: true, action: 'equipped', car };
    }

    if (this.progress.coins < car.price) {
      return { ok: false, reason: 'coins', car };
    }

    this.progress.coins -= car.price;
    this.progress.unlockedCars.push(carId);
    this.progress.selectedCarId = carId;
    this._save();
    return { ok: true, action: 'bought', car };
  }

  getUpgradeLevel(upgradeId) {
    return this.progress.upgrades[upgradeId] || 0;
  }

  getUpgradeCost(upgradeId) {
    const def = UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return null;
    const lvl = this.getUpgradeLevel(upgradeId);
    return lvl >= def.maxLevel ? null : def.costs[lvl];
  }

  buyUpgrade(upgradeId) {
    const def = UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return { ok: false, reason: 'missing' };

    const lvl = this.getUpgradeLevel(upgradeId);
    if (lvl >= def.maxLevel) return { ok: false, reason: 'max' };

    const cost = def.costs[lvl];
    if (this.progress.coins < cost) return { ok: false, reason: 'coins', cost };

    this.progress.coins -= cost;
    this.progress.upgrades[upgradeId] = lvl + 1;
    this._save();
    return { ok: true, level: lvl + 1, def };
  }

  /**
   * Combined gameplay multipliers derived from active car + purchased upgrades.
   */
  getActiveStats() {
    const car = this.getSelectedCar();
    const speedLvl = this.getUpgradeLevel('speed');
    const nitroLvl = this.getUpgradeLevel('nitro');
    const magnetLvl = this.getUpgradeLevel('magnet');
    const shieldLvl = this.getUpgradeLevel('shield');

    const speedMult = 1 + car.speedBonus + speedLvl * 0.08;
    const handlingMult = 1 + car.handlingBonus;
    const drainMult = 1 / (1 + car.nitroBonus + nitroLvl * 0.18);
    const fuelRefill = Math.round(45 * (1 + nitroLvl * 0.12));
    const magnetRadius = magnetLvl === 0 ? 0 : 75 + magnetLvl * 42;
    const shieldCharges = shieldLvl;

    return {
      car,
      speedMult,
      handlingMult,
      drainMult,
      fuelRefill,
      magnetRadius,
      shieldCharges,
    };
  }
}
