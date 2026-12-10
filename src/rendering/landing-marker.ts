import { type Container, Graphics } from 'pixi.js';
import type { JumpForecast } from '../physics/jump-forecast';
import { iso } from './projection';

/**
 * The landing guide for parkour (owner, 10/12/2026): while the player is in the air, dots follow the arc to where the feet will touch
 * down and a platform-shaped footprint marks that spot on whatever it lands on. Green when it is a platform, warm red when it is the pit, so a jump can be
 * judged before it is too late. Presentation only; it reads the same forecast the pose does.
 */
const SAFE = 0x7dffb0;
const PIT = 0xff7a5a;
/** The view's unit is one metre (the camera scales it), so every size here is in metres. */
const HALF_M = 0.5;
const TICK = 0.38;

export class LandingMarker {
  private readonly g = new Graphics();

  constructor(parent: Container) {
    this.g.zIndex = 9000;
    parent.addChild(this.g);
  }

  /** Draw the forecast, or nothing when `null`. `timeS` makes the footprint breathe. */
  update(forecast: JumpForecast | null, timeS: number): void {
    const g = this.g.clear();
    if (!forecast) return;
    const colour = forecast.floorM > 0 ? SAFE : PIT;
    const pulse = 0.5 + 0.5 * Math.sin(timeS * 10);
    const h = HALF_M * (1 + pulse * 0.05);
    // A diamond on the floor, the same shape as a platform's top, so the landing spot reads in the scene's own perspective.
    const corner = (dx: number, dy: number) => iso(forecast.x + dx * h, forecast.y + dy * h, forecast.floorM);
    const [a, b, c, d] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)] as const;
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]).fill({ color: colour, alpha: 0.1 + pulse * 0.06 });
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]).stroke({ color: colour, width: 0.025, alpha: 0.55 });
    // Bright corner brackets: the part the eye locks on to.
    const ends = [
      [a, b, d],
      [b, c, a],
      [c, d, b],
      [d, a, c],
    ] as const;
    for (const [v, n1, n2] of ends) {
      g.moveTo(v.x + (n1.x - v.x) * TICK, v.y + (n1.y - v.y) * TICK)
        .lineTo(v.x, v.y)
        .lineTo(v.x + (n2.x - v.x) * TICK, v.y + (n2.y - v.y) * TICK)
        .stroke({ color: colour, width: 0.06, alpha: 0.95, cap: 'round', join: 'round' });
    }
    // The arc: small dots that grow and brighten toward the landing.
    const n = forecast.path.length;
    for (let i = 1; i < n - 1; i++) {
      const p = forecast.path[i]!;
      const sp = iso(p.x, p.y, p.z);
      const k = i / n;
      g.circle(sp.x, sp.y, 0.025 + k * 0.03).fill({ color: colour, alpha: 0.2 + k * 0.5 });
    }
  }

  destroy(): void {
    this.g.destroy();
  }
}
