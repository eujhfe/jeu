import { T, TILE } from './constants.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.w = Math.floor(TILE * 0.6);
    this.h = Math.floor(TILE * 1.55);
    this.vx = 0;
    this.vy = 0;
    this.face = 1;
    this.animT = 0;
    this.onGround = false;
    this.climbing = false;
    this.inWater = false;
    this.headWater = false;
    this.hp = 100;
    this.hunger = 100;
    this.thirst = 100;
    this.energy = 100;
    this.oxygen = 100;
    this.diseaseT = 0;
    this.hurtFlash = 0;
    this.fallStart = null;
    this.swing = 0;
    this.onHurt = null;
  }

  cx() { return this.x + this.w / 2; }
  cy() { return this.y + this.h / 2; }

  overlapsTile(world, id) {
    const x0 = Math.floor(this.x / TILE), x1 = Math.floor((this.x + this.w - 1) / TILE);
    const y0 = Math.floor(this.y / TILE), y1 = Math.floor((this.y + this.h - 1) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (world.get(tx, ty) === id) return true;
      }
    }
    return false;
  }

  hurt(amount) {
    if (amount <= 0) return;
    this.hp -= amount;
    this.hurtFlash = 0.35;
    if (this.onHurt) this.onHurt();
  }

  update(dt, world, input) {
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.swing > 0) this.swing -= dt * 4;

    const sprinting = input.sprint && this.energy > 0 && !this.inWater;
    const speed = 150 * (sprinting ? 1.6 : 1) * (this.energy <= 0 ? 0.55 : 1) * (this.inWater ? 0.65 : 1);
    let mx = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (mx !== 0) {
      this.vx = mx * speed;
      this.face = mx;
      this.animT += dt * (this.onGround ? 11 : 5);
    } else {
      this.vx = 0;
      this.animT = 0;
    }

    const ctx = Math.floor(this.cx() / TILE);
    this.climbing =
      world.get(ctx, Math.floor(this.cy() / TILE)) === T.LADDER ||
      world.get(ctx, Math.floor(this.y / TILE)) === T.LADDER ||
      world.get(ctx, Math.floor((this.y + this.h - 2) / TILE)) === T.LADDER;
    this.inWater = this.overlapsTile(world, T.WATER);
    this.headWater = world.get(Math.floor(this.cx() / TILE), Math.floor((this.y + 4) / TILE)) === T.WATER;

    if (this.climbing) {
      this.vy = input.up ? -150 : input.down ? 160 : 0;
    } else if (this.inWater) {
      this.vy += 420 * dt;
      if (input.up || input.jump) this.vy = -130;
      if (input.down) this.vy = 150;
      this.vy = Math.max(-140, Math.min(150, this.vy));
    } else {
      this.vy += 1250 * dt;
      if (input.jump && this.onGround) this.vy = -445;
      this.vy = Math.min(this.vy, 680);
    }

    if (!this.onGround && !this.inWater && !this.climbing) {
      if (this.fallStart === null) this.fallStart = this.y;
    } else if (this.onGround) {
      if (this.fallStart !== null) {
        const dist = (this.y - this.fallStart) / TILE;
        if (dist > 6) this.hurt((dist - 6) * 8);
        this.fallStart = null;
      }
    }
    if (this.inWater || this.climbing) this.fallStart = null;

    this.onGround = false;
    this.moveCollide(world, dt);
  }

  moveCollide(world, dt) {
    this.x += this.vx * dt;
    let x0 = Math.floor(this.x / TILE);
    let x1 = Math.floor((this.x + this.w - 0.01) / TILE);
    const y0 = Math.floor(this.y / TILE);
    const y1 = Math.floor((this.y + this.h - 0.01) / TILE);
    if (this.vx > 0) {
      for (let ty = y0; ty <= y1; ty++) {
        if (world.isSolid(x1, ty)) { this.x = x1 * TILE - this.w - 0.01; this.vx = 0; break; }
      }
    } else if (this.vx < 0) {
      for (let ty = y0; ty <= y1; ty++) {
        if (world.isSolid(x0, ty)) { this.x = (x0 + 1) * TILE + 0.01; this.vx = 0; break; }
      }
    }

    this.y += this.vy * dt;
    x0 = Math.floor(this.x / TILE);
    x1 = Math.floor((this.x + this.w - 0.01) / TILE);
    const ny0 = Math.floor(this.y / TILE);
    const ny1 = Math.floor((this.y + this.h - 0.01) / TILE);
    if (this.vy > 0) {
      for (let tx = x0; tx <= x1; tx++) {
        if (world.isSolid(tx, ny1)) { this.y = ny1 * TILE - this.h - 0.01; this.vy = 0; this.onGround = true; break; }
      }
    } else if (this.vy < 0) {
      for (let tx = x0; tx <= x1; tx++) {
        if (world.isSolid(tx, ny0)) { this.y = (ny0 + 1) * TILE + 0.01; this.vy = 0; break; }
      }
    }
    if (Math.abs(this.vy) < 1 && !this.onGround) {
      const fy1 = Math.floor((this.y + this.h + 0.6) / TILE);
      for (let tx = x0; tx <= x1; tx++) {
        if (world.isSolid(tx, fy1)) { this.onGround = true; break; }
      }
    }
  }
}
