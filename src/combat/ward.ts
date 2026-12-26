/**
 * The Spiritual Monk's jade bubble (owner, 26/12/2026: "the bubble has 100 hp before it breaks"). It stands only while his Monkey King does: every blow at him
 * is spent on its health and nothing gets through, and the blow that takes the last of it breaks it. Pure: the fight raises it with the ultimate and polls
 * `takeBreak`.
 */
export interface WardSpec {
  /** What it takes before it breaks. */
  readonly hp: number;
  /** He is staggered this long as it breaks. */
  readonly breakStunS: number;
}

/** A screen that has just seen it raised waits this long for the server to say the same. */
const AGREE_S = 0.8;

export class Ward {
  /** Health left (0 = no bubble). */
  hp = 0;
  /** Seconds since the last blow on it, since it rose and since it broke. */
  hitS = 9;
  upS = 9;
  brokenS = 9;
  private broke = false;

  constructor(readonly spec: WardSpec) {}

  get up(): boolean {
    return this.hp > 0;
  }

  /** How whole it is, 0..1. */
  get wholeness(): number {
    return this.hp / this.spec.hp;
  }

  raise(): void {
    this.hp = this.spec.hp;
    this.hitS = 9;
    this.upS = 0;
  }

  /** A blow of `raw` damage lands on it. */
  blow(raw: number): void {
    this.hitS = 0;
    this.hp = Math.max(0, this.hp - raw);
    if (this.hp <= 0) this.shatter();
  }

  shatter(): void {
    this.hp = 0;
    this.brokenS = 0;
    this.broke = true;
  }

  update(dtS: number): void {
    this.hitS += dtS;
    this.upS += dtS;
    this.brokenS += dtS;
  }

  /** Once after it broke. */
  takeBreak(): boolean {
    const { broke } = this;
    this.broke = false;
    return broke;
  }

  /** Online client: the server alone decides how much is left of it. */
  adopt(hp: number): void {
    if (hp > 0) {
      if (!this.up) this.raise();
      if (hp < this.hp) this.hitS = 0;
      this.hp = hp;
    } else if (this.up && this.upS > AGREE_S) this.shatter();
  }

  reset(): void {
    this.hp = 0;
    this.hitS = 9;
    this.upS = 9;
    this.brokenS = 9;
    this.broke = false;
  }
}
