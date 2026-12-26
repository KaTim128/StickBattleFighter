/**
 * The Spiritual Monk's Jade Barrier (owner, 26/12/2026: "once opponents hit him once, everything goes down"). One layer stands round him at all times: the
 * first blow that reaches him breaks it, and it forms again only after he has gone `reformS` without being hit. Spiritual Sanctuary lays more layers over it
 * for a while, each good for one blow, and grows one back now and then. Pure: the fight asks it what a blow leaves over, and polls `takeHit`.
 */
export interface WardSpec {
  /** What the breaking blow loses to the last layer before the rest reaches him. */
  readonly soakHp: number;
  /** Seconds without being hit before it stands again. */
  readonly reformS: number;
  /** He is staggered this long as it breaks. */
  readonly breakStunS: number;
  /** After losing an outer layer, further blows within this long are spent on the same one (a beam's ticks, a flurry). */
  readonly graceS: number;
}

export interface WardReinforcement {
  readonly layers: number;
  readonly durationS: number;
  /** One lost layer grows back this often. */
  readonly regrowS: number;
}

export class Ward {
  /** Layers standing now (0 = broken). */
  layers = 1;
  /** Seconds left before a broken one stands again. */
  downS = 0;
  /** Seconds since the last blow on it, and since it broke (drawing only). */
  hitS = 9;
  brokenS = 9;
  /** The reinforcement running: its most layers, seconds left of it, and seconds to the next one grown back. */
  extra: { readonly max: number; readonly regrowS: number; leftS: number; nextS: number } | null = null;
  private graceS = 0;
  private struck = false;
  private shattered = false;

  constructor(readonly spec: WardSpec) {}

  /** How whole it is, 0..1 of what it can hold right now. */
  get wholeness(): number {
    return this.layers / (this.extra?.max ?? 1);
  }

  /** A blow of `raw` damage reaches him. Gives what is left of it, and whether this was the blow that broke the barrier. */
  blow(raw: number): { readonly left: number; readonly broke: boolean } {
    this.hitS = 0;
    if (this.layers === 0) {
      this.struck = true;
      this.downS = this.spec.reformS;
      return { left: raw, broke: false };
    }
    if (this.graceS > 0) return { left: 0, broke: false };
    if (this.layers > 1) {
      this.layers--;
      this.graceS = this.spec.graceS;
      return { left: 0, broke: false };
    }
    this.shatter();
    return { left: Math.max(0, raw - this.spec.soakHp), broke: true };
  }

  private shatter(): void {
    this.layers = 0;
    this.downS = this.spec.reformS;
    this.brokenS = 0;
    this.extra = null;
    this.struck = true;
    this.shattered = true;
  }

  /** Lay more layers over it (it is made whole first if it was broken). Cast again, it starts afresh and never adds up. */
  reinforce(r: WardReinforcement): void {
    this.layers = 1 + r.layers;
    this.downS = 0;
    this.extra = { max: 1 + r.layers, regrowS: r.regrowS, leftS: r.durationS, nextS: r.regrowS };
  }

  update(dtS: number): void {
    this.hitS += dtS;
    this.brokenS += dtS;
    this.graceS = Math.max(0, this.graceS - dtS);
    if (this.layers === 0) {
      this.downS -= dtS;
      if (this.downS <= 0) this.layers = 1;
      return;
    }
    const e = this.extra;
    if (!e) return;
    e.leftS -= dtS;
    if (e.leftS <= 0) {
      this.extra = null;
      this.layers = 1;
      return;
    }
    e.nextS = this.layers >= e.max ? e.regrowS : e.nextS - dtS;
    if (e.nextS <= 0) {
      this.layers++;
      e.nextS = e.regrowS;
    }
  }

  /** Once after a blow got to him: 'broke' as the barrier shatters, 'hit' for one that found it already down. */
  takeHit(): 'broke' | 'hit' | null {
    const how = this.shattered ? 'broke' : this.struck ? 'hit' : null;
    this.struck = false;
    this.shattered = false;
    return how;
  }

  /** For the online snapshot: layers, seconds till it stands again, seconds of reinforcement left. */
  view(): readonly [number, number, number] {
    const two = (v: number): number => Math.round(Math.max(0, v) * 100) / 100;
    return [this.layers, this.layers ? 0 : two(this.downS), two(this.extra?.leftS ?? 0)];
  }

  /** Online client: the server alone decides when it breaks. */
  adopt([layers, downS, extraS]: readonly [number, number, number]): void {
    if (layers === 0 && this.layers > 0) this.shatter();
    // Struck again while it is down: its wait began afresh.
    else if (layers === 0 && downS > this.downS + 0.4) this.struck = true;
    if (layers > 0 && layers < this.layers) this.hitS = 0;
    this.layers = layers;
    this.downS = downS;
    this.extra =
      extraS > 0
        ? { ...(this.extra ?? { regrowS: 9, nextS: 9 }), max: Math.max(layers, this.extra?.max ?? 0), leftS: extraS }
        : null;
  }

  reset(): void {
    this.layers = 1;
    this.downS = 0;
    this.extra = null;
    this.graceS = 0;
    this.hitS = 9;
    this.brokenS = 9;
    this.struck = false;
    this.shattered = false;
  }
}
