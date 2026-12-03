import type { PlayerIntents } from '../input/intents';
import type { InputFrame } from './protocol';

/**
 * Applies a networked player's input frames to the player controls the fight already uses (TD-188). Held state is set every frame; each press fires once.
 * Only the newest `seq` counts, so a late or repeated frame never replays a button.
 */
export class NetInput {
  /** The newest frame number applied (acknowledged back to the player). */
  acked = 0;
  /** The held controls of the newest applied frame (null before the first). */
  held: Pick<InputFrame, 'mx' | 'my' | 'melee' | 'sprint' | 'aim'> | null = null;

  constructor(private readonly intents: PlayerIntents) {}

  apply(f: InputFrame): boolean {
    if (f.seq <= this.acked) return false;
    this.acked = f.seq;
    this.held = { mx: f.mx, my: f.my, melee: f.melee, sprint: f.sprint, aim: f.aim };
    const i = this.intents;
    i.netAim = f.aim ?? null;
    i.setMove('net', { x: f.mx, y: f.my });
    if (f.melee) i.meleePress();
    else i.meleeRelease();
    i.sprint = f.sprint;
    for (const k of f.press) {
      if (k === 'melee') i.pressMelee();
      else if (k === 'heavy') i.pressHeavy();
      else if (k === 'dodge') i.pressDodge();
      else if (k === 'jump') i.pressJump();
      else if (k === 'tag') i.pressTag();
      else if (k === 'interact' || k === 'interactJump') {
        i.interactPress(k === 'interactJump');
        i.interactRelease();
      } else i.pressAbility(k);
    }
    return true;
  }

  /** The player vanished (dropped connection): hands off everything. */
  release(): void {
    this.intents.clear();
  }
}
