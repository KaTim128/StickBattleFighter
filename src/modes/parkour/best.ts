/** Personal best times per course, kept in this browser (display only: nothing pays out for them). */
const KEY = 'stickman-arena.parkour-best.v1';

type Book = Record<string, number>;

function read(storage: Storage | null): Book {
  try {
    const raw = storage?.getItem(KEY);
    const v: unknown = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? (v as Book) : {};
  } catch {
    return {};
  }
}

function browser(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadParkourBest(course: string, storage: Storage | null = browser()): number | null {
  const t = read(storage)[course];
  return typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : null;
}

/** Record a finishing time; says whether it beat the old best and what the best is now. */
export function recordParkourBest(
  course: string,
  timeS: number,
  storage: Storage | null = browser(),
): { isNew: boolean; bestS: number } {
  const old = loadParkourBest(course, storage);
  if (old !== null && old <= timeS) return { isNew: false, bestS: old };
  try {
    storage?.setItem(KEY, JSON.stringify({ ...read(storage), [course]: timeS }));
  } catch {
    /* a blocked store just means no saved best */
  }
  return { isNew: true, bestS: timeS };
}
