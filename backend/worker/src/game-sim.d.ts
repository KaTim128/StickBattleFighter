/**
 * The real fight, bundled in by `scripts/build.mjs` (it aliases this module name to `src/online/fight-sim.ts`). It is declared by hand because type-checking
 * the whole game against the Workers types is neither possible nor useful: the game's own typecheck covers it.
 */
declare module 'game-sim' {
  export interface FightSetup {
    readonly arena: import('../../../src/online/protocol').OnlineArena;
    readonly mode?: import('../../../src/online/seats').OnlineMode;
    readonly seats: readonly { readonly fighter: string; readonly crew?: readonly string[] }[];
  }
  export class FightSim {
    static create(setup: FightSetup): Promise<FightSim>;
    input(seat: number, frame: import('../../../src/online/protocol').InputFrame): boolean;
    takeRelay(seat: number): import('../../../src/online/protocol').InputFrame[];
    release(seat: number): void;
    eliminate(seat: number): void;
    swap(seat: number, fighter: string): boolean;
    advance(dtS: number): import('../../../src/online/snapshot').FightSnapshot[];
    readonly result: { readonly winner: 'p1' | 'p2'; readonly by: 'ko' | 'time' } | null;
    dispose(): void;
  }
}
