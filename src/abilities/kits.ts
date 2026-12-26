import { AERION_KIT } from '../data/abilities/aerion';
import { AQUARIS_KIT } from '../data/abilities/aquaris';
import { BOHEMETH_KIT } from '../data/abilities/bohemeth';
import { CHRONOS_KIT } from '../data/abilities/chronos';
import { CRAZELLA_KIT } from '../data/abilities/crazella';
import { GEARGRIND_KIT } from '../data/abilities/geargrind';
import { GOLIATH_KIT } from '../data/abilities/goliath';
import { GUNSMITH_KIT } from '../data/abilities/gunsmith';
import { GUTROT_KIT } from '../data/abilities/gutrot';
import { INFERNO_KIT } from '../data/abilities/inferno';
import { INK_CLONE_BOW_KIT, INK_MONSTER_KIT } from '../data/abilities/ink-summons';
import { INKMASTER_KIT } from '../data/abilities/inkmaster';
import { JADE_CELESTIAL_KIT, JADE_GUARDIAN_KIT, JADE_MONKEY_KIT } from '../data/abilities/jade-spirits';
import { KAHROK_KIT } from '../data/abilities/kahrok';
import { KENSHIRO_KIT } from '../data/abilities/kenshiro';
import { MAGIX_KIT } from '../data/abilities/magix';
import { MIMIC_KIT } from '../data/abilities/mimic';
import { NECRO_KIT } from '../data/abilities/necro';
import { PRISMOR_KIT } from '../data/abilities/prismor';
import { PSION_KIT } from '../data/abilities/psion';
import { PUNCTURE_KIT } from '../data/abilities/puncture';
import { QUARRION_KIT } from '../data/abilities/quarrion';
import { RAMPAGE_KIT } from '../data/abilities/rampage';
import { RAWA_KIT } from '../data/abilities/rawa';
import { RESON_KIT } from '../data/abilities/reson';
import { RIFTWALKER_KIT } from '../data/abilities/riftwalker';
import { SHROUD_KIT } from '../data/abilities/shroud';
import { SORCERER_KIT } from '../data/abilities/sorcerer';
import { SPIRITUALMONK_KIT } from '../data/abilities/spiritualmonk';
import { VESPER_KIT } from '../data/abilities/vesper';
import { VEXORIS_KIT } from '../data/abilities/vexoris';
import { VOLTAR_KIT } from '../data/abilities/voltar';
import { WRAITHWITCH_KIT } from '../data/abilities/wraithwitch';
import { ZANEI_KIT } from '../data/abilities/zanei';
import type { AbilityKit } from './ability-def';

/** Ability kits by id: a Character Definition's `abilityKit` names one (TD-039). */
export const ABILITY_KITS: Readonly<Record<string, AbilityKit>> = {
  'inferno-kit': INFERNO_KIT,
  'rampage-kit': RAMPAGE_KIT,
  'goliath-kit': GOLIATH_KIT,
  'gutrot-kit': GUTROT_KIT,
  'quarrion-kit': QUARRION_KIT,
  'crazella-kit': CRAZELLA_KIT,
  'puncture-kit': PUNCTURE_KIT,
  'sorcerer-kit': SORCERER_KIT,
  'mimic-kit': MIMIC_KIT,
  'kahrok-kit': KAHROK_KIT,
  'aquaris-kit': AQUARIS_KIT,
  'necro-kit': NECRO_KIT,
  'riftwalker-kit': RIFTWALKER_KIT,
  'zanei-kit': ZANEI_KIT,
  'shroud-kit': SHROUD_KIT,
  'vexoris-kit': VEXORIS_KIT,
  'voltar-kit': VOLTAR_KIT,
  'wraithwitch-kit': WRAITHWITCH_KIT,
  'spiritualmonk-kit': SPIRITUALMONK_KIT,
  'jade-monkey-kit': JADE_MONKEY_KIT,
  'jade-guardian-kit': JADE_GUARDIAN_KIT,
  'jade-celestial-kit': JADE_CELESTIAL_KIT,
  'vesper-kit': VESPER_KIT,
  'rawa-kit': RAWA_KIT,
  'gunsmith-kit': GUNSMITH_KIT,
  'aerion-kit': AERION_KIT,
  'kenshiro-kit': KENSHIRO_KIT,
  'chronos-kit': CHRONOS_KIT,
  'geargrind-kit': GEARGRIND_KIT,
  'prismor-kit': PRISMOR_KIT,
  'psion-kit': PSION_KIT,
  'reson-kit': RESON_KIT,
  'inkmaster-kit': INKMASTER_KIT,
  'magix-kit': MAGIX_KIT,
  'bohemeth-kit': BOHEMETH_KIT,
  'ink-clone-bow-kit': INK_CLONE_BOW_KIT,
  'ink-monster-kit': INK_MONSTER_KIT,
};
