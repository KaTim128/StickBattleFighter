import { kitAbilities } from '../../abilities/ability-def';
import type { AbilityWorld } from '../../abilities/ability-world';
import type { StatusId } from '../../combat/status-effects';
import type { HudEffect } from '../../interface/effect-list';
import type { FighterEntity } from './fighter-entity';

/** How each timed status reads. Those without an entry are parts of another and are not listed on their own. */
const STATUS_TEXT: Partial<Record<StatusId, { readonly text: string; readonly good?: boolean }>> = {
  burn: { text: 'Burning' },
  bleed: { text: 'Bleeding' },
  blind: { text: 'Blinded' },
  lockout: { text: 'Dazzled' },
  inksplat: { text: 'Ink in the eyes' },
  decay: { text: 'Curse of Decay' },
  dark: { text: 'Lights out' },
  infection: { text: 'Infected' },
  momentum: { text: 'Momentum', good: true },
  disrupt: { text: 'Off balance' },
  mute: { text: 'Muted' },
  shatter: { text: 'Defence broken' },
  slow: { text: 'Slowed' },
  aging: { text: 'Aging' },
  trap: { text: 'Trapped' },
  bind: { text: 'Bound' },
};
/** Longer than any fight: shown as lasting for good. */
const FOR_GOOD_S = 600;

const percent = (k: number): string => `${k > 1 ? '+' : '−'}${Math.round(Math.abs(k - 1) * 100)}%`;

/** Everything helping or hurting this fighter right now, with how long each has left, for the list beside its health bar. Read only: it decides nothing. */
export function fighterEffects(f: FighterEntity, world: AbilityWorld | null): HudEffect[] {
  const c = f.combatant;
  if (c.isKo) return [];
  const out: HudEffect[] = [];
  const add = (
    id: string,
    text: string,
    leftS: number | null,
    more: { good?: boolean; detail?: string } = {},
  ): void => {
    if (leftS !== null && leftS <= 0) return;
    const { good = false, detail = '' } = more;
    out.push({ id, text, detail, good, leftS: leftS !== null && leftS > FOR_GOOD_S ? null : leftS });
  };

  if (c.paralysedLeftS > 0) add('paralysed', 'Paralysed', c.paralysedLeftS);
  else if (c.state === 'stunned') add('stunned', 'Stunned', c.stunLeftS);
  const netted = c.netted;
  for (const id of c.status.active as readonly StatusId[]) {
    if (id === 'toxicity') add(id, 'Poison', null, { detail: `×${c.toxicityStacks}` });
    // Renewed on every step inside it: it lasts as long as he stays.
    else if (id === 'fog') out.push({ id, text: 'In the haze', detail: '', good: false, leftS: undefined });
    const known = STATUS_TEXT[id];
    if (!known) continue;
    const stacks = c.status.stacks(id);
    add(id, id === 'trap' && netted ? 'Netted' : known.text, c.status.leftS(id), {
      good: known.good === true,
      detail: stacks > 1 ? `×${stacks}` : '',
    });
  }

  const caster = f.caster;
  if (caster) {
    if (caster.sealedLeftS > 0)
      add('seal', caster.sealedAll ? 'All abilities locked' : 'Nerve Lock', caster.sealedLeftS);
    if (caster.locked) {
      const { slot, leftS } = caster.locked;
      add('lock', 'Locked', leftS, { detail: caster.kit[slot]?.label ?? '' });
    }
    if (caster.cooldownTax > 1) add('tax', 'Dead Arm', null, { detail: `cooldowns ${percent(caster.cooldownTax)}` });
  }
  for (const m of world?.marks ?? [])
    if (m.targetId === f.name && m.phase === 'ready')
      add('mark', m.def.name, m.leftS, { detail: `×${markFactor(m.def)}` });

  for (const s of world?.seals.list ?? [])
    if (s.targetId === f.name && s.phase === 'link') add('tether', 'Soul Tether', s.dur - s.t);

  if (c.barrierHp > 0) add('barrier', 'Shield', c.barrierLeftS, { good: true, detail: String(Math.ceil(c.barrierHp)) });
  if (c.crystalArmourHp > 0) add('armour', 'Crystal Armour', c.crystalArmourLeftS, { good: true });
  if (c.masteryEmpoweredS > 0) add('mastery', 'Sword Mastery', c.masteryEmpoweredS, { good: true });
  if (f.heldWeapon && f.weaponLeftS > 0) add('weapon', 'Conjured weapon', f.weaponLeftS, { good: true });
  const b = f.buff;
  if (b?.trait) {
    add('beast-strength', b.trait.strength, null, { good: true });
    add('beast-weakness', b.trait.weakness, null);
  }
  if (b) {
    const kit = caster?.kit;
    const source = kit && kitAbilities(kit).find((a) => a.id === f.buffSourceId);
    const faster = b.speedFactor > 1.001 ? `speed ${percent(b.speedFactor)}` : '';
    const tougher = b.damageTakenFactor < 0.999 ? `damage taken ${percent(b.damageTakenFactor)}` : '';
    // An animal's form ends by its own clock, not the buff's (the buff only has to outlast it).
    const beast = b.trait ? world?.beast.of(f.name) : null;
    add(
      'buff',
      b.label ?? source?.name ?? 'Powered up',
      beast ? Math.max(0, beast.d.durationS - beast.ageS) : b.leftS,
      {
        good: true,
        detail: b.label ? '' : faster || tougher,
      },
    );
  }
  return out;
}

const markFactor = (def: { readonly delivery: { readonly type: string } }): number =>
  (def.delivery as { damageFactor?: number }).damageFactor ?? 1;
