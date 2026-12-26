/**
 * The switch's own page (owner, 26/12/2026). The admin panel is part of the game, so it goes offline with it: this small page is served by the online
 * server, which stays up, and is where the game is switched on again. It holds no secret; it asks for the admin token, keeps it only while it is open,
 * and the server checks it on every press.
 */
export const SITE_PAGE_PATH = '/admin/site';

const HTML = (nonce: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Stickman Arena: online or offline</title>
<style nonce="${nonce}">
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1017;color:#e8ebf2;font:16px/1.5 system-ui,sans-serif}
main{box-sizing:border-box;width:min(440px,100%);padding:24px}
h1{font-size:22px;margin:0 0 8px}p{margin:0 0 16px;color:#aab2c2}
#state{padding:12px 14px;border-radius:10px;background:#171c27;color:#e8ebf2;font-weight:600}
label{display:block;margin-bottom:16px}input{box-sizing:border-box;width:100%;min-height:46px;margin-top:6px;padding:0 12px;border:1px solid #38425a;border-radius:10px;background:#0a0d13;color:inherit;font:inherit}
button{width:100%;min-height:48px;margin-bottom:10px;border:1px solid #38425a;border-radius:10px;background:#1c2433;color:inherit;font:inherit;font-weight:600;cursor:pointer}
button.go{background:#d7a83c;border-color:#d7a83c;color:#14100a}button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:3px solid #7db4ff;outline-offset:2px}[hidden]{display:none}
</style></head><body><main>
<h1>Stickman Arena</h1>
<p>Switch the game on or off for everyone. Off also makes the GitHub project private.</p>
<label>Admin token<input id="token" type="password" autocomplete="off"></label>
<button id="check">Check</button>
<p id="state" role="status" hidden></p>
<button id="flip" hidden></button>
</main><script nonce="${nonce}">
const $=(id)=>document.getElementById(id);let on=null,busy=false,timer=0;
const say=(t)=>{$('state').hidden=false;$('state').textContent=t};
function show(s){on=s.public;
say(!s.public?'Offline. The project is private.':s.deploying?'Coming online. This takes a few minutes.':s.online?'Online. Everyone can play.':'Public, but the game is not online yet.');
const half=s.public&&!s.online&&!s.deploying;$('flip').dataset.to=String(half||!s.public);
$('flip').hidden=false;delete $('flip').dataset.sure;$('flip').textContent=half||!s.public?'Put the game online':'Take the game offline';$('flip').className=half||!s.public?'go':'';
clearTimeout(timer);if(s.deploying)timer=setTimeout(()=>ask('status'),20000)}
async function ask(route,body){if(busy)return;if(!$('token').value){say('Type the admin token first.');return}
busy=true;$('check').disabled=$('flip').disabled=true;
try{const r=await fetch('/api/admin/site/'+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+$('token').value,...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)});
const s=await r.json();if(s.ok)show(s);else say(s.error)}catch{say('Could not reach the server.')}
busy=false;$('check').disabled=$('flip').disabled=false}
$('check').onclick=()=>ask('status');
$('token').onkeydown=(e)=>{if(e.key==='Enter')ask('status')};
$('flip').onclick=()=>{const f=$('flip'),to=f.dataset.to==='true';
if(!to&&!f.dataset.sure){f.dataset.sure='1';f.textContent='Press again to take it offline for everyone';return}
ask('visibility',{public:to})};
</script></body></html>`;

export function sitePage(nonce: string): Response {
  return new Response(HTML(nonce), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}
