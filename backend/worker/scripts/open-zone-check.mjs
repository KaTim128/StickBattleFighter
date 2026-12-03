// Open Zone check against a LOCAL Worker (owner, 03/12/2026): the multiplayer Open Zone has no winner, a player can change fighter at any time
// (both screens are told), and either player can end it, which puts everyone back in the room's lobby. Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   node backend/worker/scripts/open-zone-check.mjs
const base = process.env.WORKER ?? 'http://localhost:8798';
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};
const { code } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
const join = (name) =>
  new Promise((res) => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/api/rooms/${code}/ws`);
    const c = { ws, room: null, start: null, events: [], result: null, errors: [], snaps: [] };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') c.room = m.room;
      else if (m.t === 'start') c.start = m;
      else if (m.t === 'snap') c.snaps.push(m.s);
      else if (m.t === 'swap') c.events.push(m);
      else if (m.t === 'result') c.result = m;
      else if (m.t === 'error') c.errors.push(m);
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name }));
      res(c);
    };
  });
const send = (c, m) => c.ws.send(JSON.stringify(m));
const a = await join('ANN');
const b = await join('BOB');
await w(300);
send(a, { t: 'mode', mode: 'open' });
await w(300);
check('the room is in Open Zone mode', b.room?.mode === 'open');
send(a, { t: 'pick', fighter: 'inferno' });
send(b, { t: 'pick', fighter: 'shroud' });
await w(300);
send(a, { t: 'ready', ready: true });
send(b, { t: 'ready', ready: true });
await w(300);
send(a, { t: 'start' });
await w(2500);
check('the Open Zone started for both', a.start?.mode === 'open' && b.start?.mode === 'open' && a.snaps.length > 5);
await w(3000);
check('no result: there is no winner', a.result === null && b.result === null);
send(a, { t: 'swap', fighter: 'shroud' });
await w(600);
check(
  'both screens are told about the fighter change',
  [a, b].every((c) => c.events.some((e) => e.t === 'swap' && e.seat === 0 && e.fighter === 'shroud')),
);
send(a, { t: 'swap', fighter: 'nobody-here' });
await w(300);
check(
  'an unknown fighter is refused',
  a.errors.some((e) => e.code === 'bad-fighter'),
);
send(b, { t: 'stop' });
await w(800);
check('Leave ends it for both: both get the result', a.result?.by === 'ended' && b.result?.by === 'ended');
check(
  'the room is back in its lobby with the new fighter kept',
  a.room?.phase === 'lobby' && a.room.members[0]?.fighter === 'shroud',
);
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
