// Four-player (2 vs 2) check of the online Worker, no browsers (Phase 2). Needs a LOCAL Worker running, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   node backend/worker/scripts/four-player-check.mjs
// Four Node clients make a 2 vs 2 room, pick sides, start, and send controls. The check passes only if the start message names four seats, snapshots carry four
// fighters, a client's walking is relayed to the other three (each in its own seat order), and a player who leaves is knocked out while the fight goes on.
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
    const c = { ws, name, room: null, start: null, snaps: [], relays: 0, result: null, errors: [] };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') c.room = m.room;
      else if (m.t === 'start') c.start = m;
      else if (m.t === 'snap') {
        c.snaps.push(m.s);
        if (m.relays?.some((r) => r.length > 0)) c.relays++;
      } else if (m.t === 'result') c.result = m;
      else if (m.t === 'error') c.errors.push(m);
    };
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', name }));
      res(c);
    };
  });
const send = (c, m) => c.ws.send(JSON.stringify(m));

const host = await join('ANN');
await w(300);
send(host, { t: 'mode', mode: '2v2' });
await w(300);
const rest = [];
for (const n of ['BOB', 'CY', 'DI']) {
  rest.push(await join(n));
  await w(200);
}
const all = [host, ...rest];
check(
  'host switched the room to 2 vs 2',
  all.every((c) => c.room?.mode === '2v2'),
);
check('four players are in the room', host.room?.members.length === 4);
const fifth = await join('EDDIE');
await w(400);
check(
  'a fifth player is refused',
  fifth.errors.some((e) => e.code === 'room-full'),
);
fifth.ws.close();

// Teams: ANN and BOB are team 0 by default balance? Joiners alternate: ANN 0, BOB 1, CY 0, DI 1. Move BOB to team 0 and ANN to team 1 -> A:BOB,CY  B:ANN,DI.
send(host, { t: 'team', team: 1 });
send(rest[0], { t: 'team', team: 0 });
await w(300);
for (const c of all) send(c, { t: 'pick', fighter: ['inferno', 'shroud', 'inferno', 'shroud'][all.indexOf(c)] });
await w(300);
for (const c of all) send(c, { t: 'ready', ready: true });
await w(300);
send(host, { t: 'start' });
await w(2500);

check(
  'every client got the start message with four seats',
  all.every((c) => c.start?.mode === '2v2' && c.start.seats.length === 4),
);
// BOB, CY (team 0) take seats 0 and 1; ANN, DI seats 2 and 3.
const seatOf = (c) => Number(c.room.you.slice(1)) - 1;
check(
  'seats put team 0 first',
  [rest[0], rest[1], host, rest[2]].map(seatOf).join() === '0,1,2,3',
  [rest[0], rest[1], host, rest[2]].map(seatOf).join(),
);
check(
  'snapshots carry four fighters',
  all.every((c) => c.snaps.at(-1)?.fighters.length === 4),
);

// Seat 0 (BOB) walks: the other three clients are sent his frames as relays.
const bob = rest[0];
let seq = 0;
for (let i = 0; i < 20; i++) {
  send(bob, { t: 'input', frame: { seq: ++seq, mx: 1, my: 0, melee: false, sprint: false, press: [] } });
  await w(50);
}
await w(600);
const x0 = bob.snaps.at(-1).fighters[0].x;
check('seat 0 moved on the server', x0 > bob.snaps[0].fighters[0].x + 0.5, `${bob.snaps[0].fighters[0].x} -> ${x0}`);
check(
  'the other three players were sent his controls',
  [rest[1], host, rest[2]].every((c) => c.relays > 0),
);
check('he was not sent his own', bob.relays === 0);

// DI (seat 3) leaves: the fight goes on and the fighter is knocked out.
send(rest[2], { t: 'leave' });
await w(1200);
const last = host.snaps.at(-1);
check('the fight continues after a leaver', host.result === null && host.snaps.length > 10);
check('the leaver is knocked out', last.fighters[3].hp === 0, `hp ${last.fighters[3].hp}`);
for (const c of all) c.ws.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
