/**
 * The real fight, bundled in by `scripts/build.mjs` (it aliases this module name to `src/online/fight-sim.ts`). It is declared by hand because type-checking
 * the whole game against the Workers types is neither possible nor useful: the game's own typecheck covers it.
 */
declare module 'game-sim' {
  export interface FightSetup {
    readonly arena: import('../../../src/online/protocol').OnlineArena;
    readonly seats: readonly [{ readonly fighter: string }, { readonly fighter: string }];
  }
  export class FightSim {
    static create(setup: FightSetup): Promise<FightSim>;
    input(seat: 0 | 1, frame: import('../../../src/online/protocol').InputFrame): boolean;
    takeRelay(seat: 0 | 1): import('../../../src/online/protocol').InputFrame[];
    release(seat: 0 | 1): void;
    advance(dtS: number): import('../../../src/online/snapshot').FightSnapshot[];
    readonly result: { readonly winner: 'p1' | 'p2'; readonly by: 'ko' | 'time' } | null;
    dispose(): void;
  }
}
