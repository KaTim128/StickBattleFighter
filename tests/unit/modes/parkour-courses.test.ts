import { describe, expect, it } from 'vitest';
import { COURSES, checkCourse, courseArena, hops, LIMITS, roleOf } from '../../../src/modes/parkour/course';

describe('parkour courses', () => {
  for (const c of COURSES) {
    it(`${c.name} is fair: every hop within the heaviest fighter's reach, nothing outside the arena`, () => {
      expect(checkCourse(c)).toEqual([]);
      expect(hops(c).length).toBe(c.pads.length - 1);
      expect(c.checkpoints.length).toBeGreaterThanOrEqual(3);
    });

    it(`${c.name} becomes an ordinary fight arena: platform props, the start under the player`, () => {
      const a = courseArena(c);
      expect(a.props.filter((p) => p.kind === 'platform')).toHaveLength(c.pads.length);
      expect(a.playerStart.x).toBe(c.pads[0]!.x);
      expect(roleOf(c, 0)).toBe('start');
      expect(roleOf(c, c.pads.length - 1)).toBe('finish');
      expect(a.props.filter((p) => p.kind === 'crate').length).toBeGreaterThan(0);
    });
  }

  it('the courses get harder: longer, and with tighter pads', () => {
    const [a, b, c] = COURSES;
    expect(b!.pads.length).toBeGreaterThan(a!.pads.length);
    expect(c!.pads.length).toBeGreaterThan(b!.pads.length);
    const meanGap = (x: (typeof COURSES)[number]) => hops(x).reduce((s, h) => s + h.gapM, 0) / hops(x).length;
    expect(meanGap(c!)).toBeGreaterThan(meanGap(a!));
    expect(LIMITS.gapM).toBe(2);
  });

  it('every course has every kind of obstacle the brief asks for', () => {
    for (const c of COURSES) {
      expect(c.pads.some((p) => p.slide)).toBe(true);
      expect(c.pads.some((p) => p.wall)).toBe(true);
      expect(c.pads.some((p) => Math.min(p.w, p.d) <= LIMITS.smallM)).toBe(c.level > 1);
      expect(new Set(c.pads.map((p) => p.h)).size).toBeGreaterThan(3);
    }
    expect(COURSES.slice(1).every((c) => c.pads.some((p) => p.vanish))).toBe(true);
  });

  it('every gate pad is the kind the checker says, and start, checkpoints and finish stay still', () => {
    for (const c of COURSES) {
      c.pads.forEach((p) => {
        expect(p.gate).toBe(!!p.slide || !!p.vanish || !!p.wall || Math.min(p.w, p.d) <= LIMITS.smallM);
      });
      for (const i of [0, ...c.checkpoints, c.pads.length - 1]) {
        expect(c.pads[i]!.slide).toBeUndefined();
        expect(c.pads[i]!.vanish).toBeUndefined();
      }
    }
  });

  it('a course the checker rejects is reported', () => {
    const bad = { ...COURSES[0]!, pads: [COURSES[0]!.pads[0]!, { ...COURSES[0]!.pads[1]!, x: 40, h: 3 }] };
    expect(checkCourse(bad).length).toBeGreaterThan(0);
  });
});
