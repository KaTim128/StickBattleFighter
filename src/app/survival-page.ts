import { Graphics } from 'pixi.js';
import { SURVIVAL, SurvivalSim, seeded, WAVES, type ZombieKind } from '../modes/survival/sim';
import { createMiniFrame } from './mini-mode';

/**
 * The DX07 Zombie Survival page (`?mode=survival`, plan Phase 9): hold out through five waves, then reach the extraction point. Move with the keys or stick; DX07 fires on its
 * own; Space (or BURST) fires a close fan of shots. The rules live in `modes/survival/sim.ts`.
 */
declare global {
  interface Window {
    __survival?: { sim: SurvivalSim };
  }
}

const COLOUR: Record<ZombieKind, number> = { walker: 0x7fbf5a, runner: 0xc7d94a, brute: 0x4f8f6a };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export async function bootstrapSurvival(elements: { container: HTMLElement; status: HTMLElement }): Promise<void> {
  const frame = await createMiniFrame(elements, {
    bodyClass: 'survival',
    background: 0x07090a,
    ready: 'DX07 Zombie Survival',
  });
  // The touch layer's one extra button is the Burst here.
  const touchBurst = document.querySelector<HTMLButtonElement>('.touch-controls .util-button');
  if (touchBurst) {
    touchBurst.textContent = 'BURST';
    touchBurst.setAttribute('aria-label', 'Burst');
  }
  const seed = Number(frame.params.get('seed')) || Math.floor(Math.random() * 1e9);
  let sim = new SurvivalSim(seeded(seed));
  window.__survival = { sim };

  const hud = el('div', 'mm-hud');
  const top = el('div', 'mm-top');
  const waveEl = el('span', 'mm-clock', '');
  const hpEl = el('span', '', '');
  const killsEl = el('span', '', '');
  const burstEl = el('span', '', '');
  top.append(waveEl, hpEl, killsEl, burstEl);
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
    sim = new SurvivalSim(seeded(Math.floor(Math.random() * 1e9)));
    window.__survival = { sim };
    msg.hidden = true;
    ended = false;
  };
  corner.append(
    button('Restart', restart),
    button('Main Menu', () => frame.leaveToMenu()),
  );
  hud.append(top, msg, corner);
  document.body.append(hud);

  const g = new Graphics();
  frame.stage.addChild(g);
  let ended = false;

  const update = (dt: number): void => {
    const m = frame.intents.move;
    sim.step(dt, { mx: m.x, my: m.y, burst: frame.intents.consumeJump() });
    if ((sim.phase === 'won' || sim.phase === 'lost') && !ended) {
      ended = true;
      msg.replaceChildren(
        el('h2', '', sim.phase === 'won' ? 'EXTRACTED' : 'OVERRUN'),
        el(
          'div',
          '',
          `Waves ${sim.phase === 'won' ? WAVES.length : sim.wave + 1}/${WAVES.length} · Kills ${sim.kills}`,
        ),
      );
      const row = el('div', 'mm-row');
      row.append(
        button('Play again', restart, 'mm-btn primary'),
        button('Main Menu', () => frame.leaveToMenu()),
      );
      msg.append(row);
      msg.hidden = false;
    }
  };

  const draw = (): void => {
    const { width, height } = frame.viewport();
    const k = Math.max(24, Math.min(48, height / 13)); // about 13 m of arena fits the screen height
    const sx = (x: number): number => width / 2 + (x - sim.px) * k;
    const sy = (y: number): number => height / 2 + (y - sim.py) * k;
    g.clear();
    g.rect(sx(0), sy(0), SURVIVAL.arena.w * k, SURVIVAL.arena.h * k)
      .fill(0x10151a)
      .stroke({ width: 3, color: 0x3b4a55 });
    // A faint ground grid so movement reads.
    for (let x = 0; x <= SURVIVAL.arena.w; x += 4)
      g.moveTo(sx(x), sy(0)).lineTo(sx(x), sy(SURVIVAL.arena.h)).stroke({ width: 1, color: 0x1a222a });
    for (let y = 0; y <= SURVIVAL.arena.h; y += 4)
      g.moveTo(sx(0), sy(y)).lineTo(sx(SURVIVAL.arena.w), sy(y)).stroke({ width: 1, color: 0x1a222a });
    if (sim.phase === 'extraction' || sim.phase === 'won')
      g.circle(sx(sim.extraction.x), sy(sim.extraction.y), SURVIVAL.extractionRadiusM * k)
        .fill({ color: 0xffd24a, alpha: 0.35 })
        .stroke({ width: 3, color: 0xffd24a });
    for (const z of sim.zombies) {
      const c = COLOUR[z.kind];
      const r = (z.kind === 'brute' ? 0.5 : 0.32) * k;
      const x = sx(z.x);
      const y = sy(z.y);
      g.ellipse(x, y + r * 0.9, r * 0.9, r * 0.4).fill({ color: 0x000000, alpha: 0.4 });
      g.circle(x, y - r * 0.4, r * 0.55).fill(c);
      g.moveTo(x, y - r * 0.2)
        .lineTo(x, y + r * 0.7)
        .stroke({ width: z.kind === 'brute' ? 6 : 3, color: c, cap: 'round' });
      g.moveTo(x - r * 0.9, y)
        .lineTo(x + r * 0.9, y)
        .stroke({ width: z.kind === 'brute' ? 5 : 3, color: c, cap: 'round' });
    }
    for (const s of sim.shots)
      g.moveTo(sx(s.x1), sy(s.y1))
        .lineTo(sx(s.x2), sy(s.y2))
        .stroke({ width: 2, color: 0xfff1a8, alpha: 1 - s.ageS / 0.12 });
    const px = sx(sim.px);
    const py = sy(sim.py);
    g.ellipse(px, py + 0.35 * k, 0.3 * k, 0.14 * k).fill({ color: 0x000000, alpha: 0.5 });
    g.circle(px, py - 0.45 * k, 0.16 * k).fill(0x5ac8ff);
    g.moveTo(px, py - 0.3 * k)
      .lineTo(px, py + 0.3 * k)
      .stroke({ width: 4, color: 0x5ac8ff, cap: 'round' });
    g.moveTo(px, py - 0.15 * k)
      .lineTo(px + Math.cos(sim.facing) * 0.55 * k, py - 0.15 * k + Math.sin(sim.facing) * 0.55 * k)
      .stroke({ width: 4, color: 0xffd8b0, cap: 'round' });

    waveEl.textContent =
      sim.phase === 'intermission'
        ? `WAVE ${sim.wave + 1} CLEARED`
        : sim.phase === 'extraction' || sim.phase === 'won'
          ? 'REACH THE EXTRACTION'
          : `WAVE ${sim.wave + 1}/${WAVES.length}`;
    hpEl.textContent = `HP ${Math.ceil(sim.hp)}`;
    killsEl.textContent = `KILLS ${sim.kills}`;
    burstEl.textContent = sim.burstLeftS > 0 ? `BURST ${sim.burstLeftS.toFixed(1)}s` : 'BURST READY';
  };

  frame.start(update, draw);
}
