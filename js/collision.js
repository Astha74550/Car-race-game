/**
 * AABB (Axis-Aligned Bounding Box) collision detection helpers.
 * Uses subtle forgiving insets on cars so neon glow halos never cause unfair hits.
 */

/**
 * Standard Axis-Aligned Bounding Box intersection test.
 * @param {{x:number, y:number, w:number, h:number}} a
 * @param {{x:number, y:number, w:number, h:number}} b
 * @returns {boolean}
 */
export function checkAABB(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * Compute an inset collision rectangle for a vehicle centered at (entity.x, entity.y).
 * @param {{x:number, y:number, width:number, height:number}} entity
 * @param {number} padXRatio horizontal inset ratio per side
 * @param {number} padYRatio vertical inset ratio per side
 * @returns {{x:number, y:number, w:number, h:number}}
 */
export function getCenteredBox(entity, padXRatio = 0.1, padYRatio = 0.08) {
  const w = entity.width * (1 - padXRatio * 2);
  const h = entity.height * (1 - padYRatio * 2);
  return {
    x: entity.x - w * 0.5,
    y: entity.y - h * 0.5,
    w,
    h,
  };
}

/**
 * Check if the player collides with any enemy car.
 * Returns the first colliding enemy car, or null.
 * @param {object} player
 * @param {Array<object>} enemies
 * @returns {object|null}
 */
export function findCarCollision(player, enemies) {
  const playerBox = getCenteredBox(player, 0.13, 0.09);

  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i];
    const enemyBox = getCenteredBox(enemy, 0.12, 0.09);
    if (checkAABB(playerBox, enemyBox)) {
      return enemy;
    }
  }
  return null;
}

/**
 * Return indices of all green fuel orbs colliding with the player.
 * Uses a generous pickup box so collecting orbs feels crisp and rewarding.
 * @param {object} player
 * @param {Array<object>} fuels
 * @returns {Array<number>}
 */
export function findFuelCollisions(player, fuels) {
  const playerBox = getCenteredBox(player, 0.02, 0.02);
  const collectedIndices = [];

  for (let i = 0; i < fuels.length; i++) {
    const orb = fuels[i];
    const pickupSize = orb.radius * 2.25;
    const orbBox = {
      x: orb.x - pickupSize * 0.5,
      y: orb.y - pickupSize * 0.5,
      w: pickupSize,
      h: pickupSize,
    };

    if (checkAABB(playerBox, orbBox)) {
      collectedIndices.push(i);
    }
  }
  return collectedIndices;
}

/**
 * Return indices of all golden coins colliding with the player.
 * Uses a generous pickup box so scooping up coin streams feels super crisp.
 * @param {object} player
 * @param {Array<object>} coins
 * @returns {Array<number>}
 */
export function findCoinCollisions(player, coins) {
  const playerBox = getCenteredBox(player, -0.06, -0.04);
  const collectedIndices = [];

  for (let i = 0; i < coins.length; i++) {
    const coin = coins[i];
    const pickupSize = coin.radius * 2.4;
    const coinBox = {
      x: coin.x - pickupSize * 0.5,
      y: coin.y - pickupSize * 0.5,
      w: pickupSize,
      h: pickupSize,
    };

    if (checkAABB(playerBox, coinBox)) {
      collectedIndices.push(i);
    }
  }
  return collectedIndices;
}
