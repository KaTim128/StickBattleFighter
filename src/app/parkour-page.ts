import { Graphics } from 'pixi.js';
import { COURSES, type Course } from '../modes/parkour/course';
import { isNewBest, ParkourSim, surfaceAt } from '../modes/parkour/sim';
import { createMiniFrame } from './mini-mode';

/**
 * The Parkour Challenge page (`?mode=parkour`, plan Phase 8): a course of platforms, gaps and moving ledges seen from above. Height is shown with a raised
 * edge and a shadow under the runner. Movement keys or the stick to move, Space or JUMP to jump. The rules live in `modes/parkour/sim.ts`.
 */
declare global {
  interface Window {
    __parkour?: { sim: ParkourSim; course: Course };
  }
}

const bestKey = (course: Course): string => `stickman-arena.parkour.best.${course.id}`;
const loadBest = (course: Course): number | null => {
  try {
    const v = Number(localStorage.getItem(bestKey(course)));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
};
const saveBest = (course: Course, t: number): void => {
  try {
    localStorage.setItem(bestKey(course), String(t));
  } catch {
    // A full or blocked store only means the best time is not kept; the run itself is unaffected.
  }
};
const fmt = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export async function bootstrapParkour(elements: { container: HTMLElement; status: HTMLElement }): Promise<void> {
  const frame = await createMiniFrame(elements, {
    bodyClass: 'parkour',
    background: 0x05060a,
    ready: 'Parkour Challenge',
  });
  const course = COURSES[0]!;
  const sim = new ParkourSim(course);
  window.__parkour = { sim, course };
  let best = loadBest(course);
  let newBest = false;

  const hud = el('div', 'mm-hud');
  const top = el('div', 'mm-top');
  const title = el('span', '', course.name.toUpperCase());
  const clock = el('span', 'mm-clock', '0:00.00');
  const cp = el('span', '', '');
  const bestEl = el('span', '', '');
  top.append(title, clock, cp, bestEl);
  const msg = el('div', 'mm-msg');
  msg.hidden = true;
  const corner = el('div', 'mm-corner');
  const button = (label: string, onClick: () => void, cls = 'mm-btn'): HTMLButtonElement => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };
  const restart = (): void => {
    sim.restart();
    newBest = false;
    msg.hidden = true;
  };
  corner.append(
    button('Restart', restart),
    button('Main Menu', () => frame.leaveToMenu()),
  );
  hud.append(top, msg, corner);
  document.body.append(hud);

  const g = new Graphics();
  frame.stage.addChild(g);
  const PX_PER_M = (): number => Math.max(28, Math.min(64, frame.viewport().width / 20));
  const Z_PX = 16; // pixels a metre of height lifts things on screen

  let wasFinished = false;
  const update = (dt: number): void => {
    const m = frame.intents.move;
    const jump = frame.intents.consumeJump();
    sim.step(dt, { mx: m.x, my: m.y, jump });
    if (sim.state.finished && !wasFinished) {
      wasFinished = true;
      newBest = isNewBest(sim.state.timeS, best);
      if (newBest) {
        best = sim.state.timeS;
        saveBest(course, best);
      }
      msg.replaceChildren(
        el('h2', '', 'COURSE COMPLETE'),
        el('div', '', `Time ${fmt(sim.state.timeS)}${newBest ? ' · NEW BEST!' : ''}`),
        el('div', '', `Falls ${sim.state.falls}`),
      );
      const row = el('div', 'mm-row');
      row.append(
        button(
          'Run again',
          () => {
            restart();
            wasFinished = false;
          },
          'mm-btn primary',
        ),
        button('Main Menu', () => frame.leaveToMenu()),
      );
      msg.append(row);
      msg.hidden = false;
    }
  };

  const draw = (): void => {
    const s = sim.state;
    const { width, height } = frame.viewport();
    const k = PX_PER_M();
    const sx = (x: number): number => width / 2 + (x - s.x) * k;
    const sy = (y: number): number => height / 2 + (y - s.y) * k;
    g.clear();
    // Surfaces low to high, each with a darker front edge so height reads from above.
    const order = [...course.surfaces].sort((a, b) => a.height - b.height);
    for (const surf of order) {
      const r = surfaceAt(surf, sim.clock);
      const lift = surf.height * Z_PX;
      const shade = Math.min(1, 0.45 + surf.height * 0.3);
      const top = (Math.round(60 * shade) << 16) | (Math.round(90 * shade) << 8) | Math.round(120 * shade);
      g.rect(sx(r.x), sy(r.y) - lift + 6 + lift, r.w * k, r.h * k).fill(0x0b1018);
      g.rect(sx(r.x), sy(r.y) - lift, r.w * k, r.h * k)
        .fill(top)
        .stroke({ width: 2, color: 0x8fb4d9 });
      g.rect(sx(r.x), sy(r.y) - lift + r.h * k, r.w * k, Math.min(lift, 10) + 4).fill(0x1c2733);
    }
    const lift = (h: number): number => h * Z_PX;
    course.checkpoints.forEach((c, i) => {
      g.rect(sx(c.x), sy(c.y) - lift(0.8), c.w * k, c.h * k).fill({
        color: i <= s.checkpoint ? 0x4cff9a : 0x2c7a52,
        alpha: 0.35,
      });
    });
    const f = course.finish;
    g.rect(sx(f.x), sy(f.y) - lift(1.2), f.w * k, f.h * k).fill({ color: 0xffd24a, alpha: 0.4 });
    // The runner: a shadow on whatever is below, then the body lifted by its height.
    g.ellipse(
      sx(s.x),
      sy(s.y) - lift(Math.max(0, s.on >= 0 ? course.surfaces[s.on]!.height : 0)),
      0.32 * k,
      0.16 * k,
    ).fill({ color: 0x000000, alpha: 0.5 });
    const bx = sx(s.x);
    const by = sy(s.y) - lift(s.z);
    g.circle(bx, by - 1.55 * k * 0.5, 0.16 * k).fill(0xff8a3d);
    g.moveTo(bx, by - 1.35 * k * 0.5)
      .lineTo(bx, by - 0.55 * k * 0.5)
      .stroke({ width: 4, color: 0xff8a3d, cap: 'round' });
    g.moveTo(bx, by - 0.55 * k * 0.5)
      .lineTo(bx - 0.18 * k, by)
      .moveTo(bx, by - 0.55 * k * 0.5)
      .lineTo(bx + 0.18 * k, by)
      .stroke({ width: 4, color: 0xff8a3d, cap: 'round' });
    g.moveTo(bx, by - 1.15 * k * 0.5)
      .lineTo(bx - 0.25 * k, by - 0.75 * k * 0.5)
      .moveTo(bx, by - 1.15 * k * 0.5)
      .lineTo(bx + 0.25 * k, by - 0.75 * k * 0.5)
      .stroke({ width: 4, color: 0xffd8b0, cap: 'round' });

    clock.textContent = fmt(s.timeS);
    cp.textContent = `CHECKPOINT ${s.checkpoint + 1}/${course.checkpoints.length}`;
    bestEl.textContent = best === null ? 'BEST --' : `BEST ${fmt(best)}`;
  };

  frame.start(update, draw);
}
