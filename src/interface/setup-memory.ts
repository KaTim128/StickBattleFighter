/**
 * The team modes' last setup (owner, 22/12/2026): who is on each side and whether the player is watching. Every fight is its own page load, so this is kept
 * in the browser. It changes only when the player changes it: navigating, a result card or a new fight never re-rolls a team or drops Spectate.
 */
export interface FourSetup {
  readonly watch: boolean;
  /** Eight fighter ids: your side first. */
  readonly slots: readonly string[];
  readonly arena: string;
  readonly difficulty: string;
}

export interface TeamSetups {
  /** 2 vs 2: watch two AI pairs instead of fighting. */
  readonly watch2v2: boolean;
  /** 2 vs 2: draft the partner and opponents at random (otherwise the player picks them). */
  readonly random2v2: boolean;
  readonly ally: string | null;
  readonly foes2v2: readonly [string, string] | null;
  /** Tag Team: the player's three, in order. */
  readonly tagTeam: readonly string[];
  readonly tagFoes: readonly string[];
  readonly four: FourSetup | null;
}

const KEY = 'stickman-arena.team-setups';

const EMPTY: TeamSetups = {
  watch2v2: false,
  random2v2: true,
  ally: null,
  foes2v2: null,
  tagTeam: [],
  tagFoes: [],
  four: null,
};

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function clean(raw: unknown): TeamSetups {
  if (typeof raw !== 'object' || raw === null) return EMPTY;
  const o = raw as Record<string, unknown>;
  const foes = ids(o.foes2v2);
  const four = typeof o.four === 'object' && o.four !== null ? (o.four as Record<string, unknown>) : null;
  return {
    watch2v2: o.watch2v2 === true,
    random2v2: o.random2v2 !== false,
    ally: typeof o.ally === 'string' ? o.ally : null,
    foes2v2: foes.length === 2 ? [foes[0]!, foes[1]!] : null,
    tagTeam: ids(o.tagTeam).slice(0, 3),
    tagFoes: ids(o.tagFoes).slice(0, 3),
    four:
      four && ids(four.slots).length === 8
        ? {
            watch: four.watch === true,
            slots: ids(four.slots),
            arena: typeof four.arena === 'string' ? four.arena : '',
            difficulty: typeof four.difficulty === 'string' ? four.difficulty : '',
          }
        : null,
  };
}

/** Reads and writes the saved setups. Without storage (private browsing) it lasts as long as the page. */
export class SetupMemory {
  private current: TeamSetups;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(storage?.getItem(KEY) ?? 'null');
    } catch {
      // A damaged entry: start from the defaults.
    }
    this.current = clean(raw);
  }

  get value(): TeamSetups {
    return this.current;
  }

  save(patch: Partial<TeamSetups>): void {
    this.current = { ...this.current, ...patch };
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.current));
    } catch {
      // Storage full or blocked: the choice still holds for this page.
    }
  }
}

/** The saved fighters if every one is still on offer and there are `count` of them, otherwise null (draft afresh). */
export function stillOffered(saved: readonly string[], offered: readonly string[], count: number): string[] | null {
  return saved.length === count && saved.every((id) => offered.includes(id)) ? [...saved] : null;
}
