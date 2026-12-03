// Room persistence check against a LOCAL Worker (owner, 03/12/2026): the host can leave and come back to the same room, a finished fight returns everyone to
// the lobby, and a host who cannot get back can replace the old room. Needs, from the repo root:
//   (cd backend/worker && npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*')
//   node backend/worker/scripts/room-persistence-check.mjs      (takes about 45 s: it waits past the 30 s guest reconnect window)
const base = process.env.WORKER ?? 'http://localhost:8798';
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};
const create = async () => (await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json()).code;
const join = (code, name, token) =>
  new Promise((res) => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/api/rooms/${code}/ws`);
    const c = {
      ws,
      room: null,
      token: null,
      start: null,
      result: null,
      closed: null,
      errors: [],
      refused: false,
      snaps: 0,
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'room') {
        c.room = m.room;
        c.token = m.room.token;
      } else if (m.t === 'start') c.start = m;
      else if (m.t === 'snap') c.snaps++;
      else if (m.t === 'result') c.result = m;
      else if (m.t === 'closed') c.closed = m.reason;
      else if (m.t === 'error') c.errors.push(m);
    };
    ws.onopen = () => {
      ws.send(JSON.stringify(token ? { t: 'hello', name, token } : { t: 'hello', name }));
      res(c);
    };
    ws.onerror = () => {
      c.refused = true;
      res(c);
    };
  });
const send = (c, m) => c.ws.send(JSON.stringify(m));

const code = await create();
let host = await join(code, 'ANN');
const guest = await join(code, 'BOB');
await w(400);
check('two players in the room', host.room?.members.length === 2);

// The host switches to another app: their socket closes. Past the old 30 s limit the room and the host's seat are still there.
const hostToken = host.token;
host.ws.close();
await w(36000);
check(
  'the friend still sees the room open after the host was away over 35 s',
  guest.closed === null && guest.room !== null,
);
host = await join(code, 'ANN', hostToken);
await w(500);
check(
  'the host comes back to the SAME code and seat',
  host.room?.code === code && host.room.members.some((m) => m.host && m.name === 'ANN'),
  host.errors.map((e) => e.message).join(),
);
check('still two players, nobody lost', host.room?.members.length === 2);

// A fight, then the guest leaves for good: the result arrives and the room goes back to its lobby with both... the host stays.
send(host, { t: 'pick', fighter: 'inferno' });
send(guest, { t: 'pick', fighter: 'shroud' });
await w(300);
send(host, { t: 'ready', ready: true });
send(guest, { t: 'ready', ready: true });
await w(300);
send(host, { t: 'start' });
await w(2500);
check('the fight started', host.start !== null && host.snaps > 5);
send(guest, { t: 'leave' });
await w(1200);
check('the leaving player forfeits and the host gets a result', host.result?.winner === 'p1');
check(
  'the room is back in its lobby, host still in it, fighter kept, nobody ready',
  host.room?.phase === 'lobby' && host.room.members[0]?.fighter === 'inferno' && !host.room.members[0].ready,
);
// A new friend joins and they play again from the same room.
const friend = await join(code, 'CY');
await w(400);
send(friend, { t: 'pick', fighter: 'shroud' });
await w(200);
send(host, { t: 'ready', ready: true });
send(friend, { t: 'ready', ready: true });
await w(300);
send(host, { t: 'start' });
await w(2000);
check('they replay from the same room', friend.start !== null && friend.snaps > 3);
friend.ws.close();
host.ws.close();

// A host who cannot get back replaces the old room: the old one is closed (host leaves), a new code works.
const oldCode = await create();
const oldHost = await join(oldCode, 'DI');
await w(300);
const oldToken = oldHost.token;
oldHost.ws.close();
await w(300);
const closer = await join(oldCode, 'DI', oldToken);
await w(300);
send(closer, { t: 'leave' });
await w(500);
const probe = await join(oldCode, 'DI', oldToken);
await w(500);
check('the old room is gone after it was discarded', probe.refused || probe.room === null);
const fresh = await create();
check('a new room has a different code', fresh !== oldCode);
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
