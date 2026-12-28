const http = require('http');

const PORT = process.env.PORT || 3000;
const ADMIN_ID = 0; // впишіть сюди свій Telegram ID замість 0

const I = [
  ['🧸', 'Ведмедик', 13],
  ['💝', 'Серце', 13],
  ['🌹', 'Роза', 21],
  ['🎁', 'Подарунок', 21],
  ['🎂', 'Торт', 43],
  ['💐', 'Букет', 43],
  ['💍', 'Кільце', 83],
  ['💎', 'Алмаз', 83],
  ['🍭', 'Lol Pop', 500],
  ['✖️', 'Порожньо', 0]
];

const C = [
  ['Фармкейс', '🎃', 7, [30, 0, 0, 0, 0, 0, 0, 0, 0, 70]],
  ['Стартовий', '👻', 15, [20, 20, 10, 10, 2, 2, 0.5, 0.5, 0, 35]],
  ['Неоновий', '🦇', 38, [17.5, 17.5, 21, 21, 9, 9, 0.5, 0.5, 0, 4]],
  ['NFT кейс', '🧛', 75, [0, 0, 16, 16, 20, 20, 12, 12, 1, 3]]
];

const users = {};
const mult = (k, m) => {
  let x = 0.9;
  for (let i = 0; i < k; i++) x *= (25 - i) / (25 - m - i);
  const b = 0.9;
  return (x + b) / 2;
};
const roll = (w) => {
  let r = Math.random() * 100;
  for (let i = 0; i < w.length; i++) {
    r -= w[i];
    if (r < 0) return i;
  }
  return 9;
};

function getD(id, seed) {
  if (!users[id]) {
    const base = seed && typeof seed === 'object' ? seed : {};
    users[id] = {
      bal: base.bal || 0,
      inv: Array.isArray(base.inv) ? base.inv : [],
      day: base.day || '',
      last: base.last || 0,
      opened: base.opened || 0,
      task: Boolean(base.task),
      admin5k: Boolean(base.admin5k),
      t5000: Boolean(base.t5000),
      mine: base.mine || null
    };
  }
  const D = users[id];
  if (Number(id) === ADMIN_ID && !D.admin5k) {
    D.admin5k = true;
    D.bal += 5000;
  }
  if (!D.t5000) {
    D.t5000 = true;
    D.bal += 5000;
  }
  return D;
}

const HTML = `<!doctype html><html lang="uk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>VINOR CASES</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
:root{--bg:#120b14;--card:#2a1630;--ink:#fff3e6;--mute:#c4a99f;--gold:#ff8a1f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px system-ui,sans-serif;padding:16px 16px calc(80px + env(safe-area-inset-bottom))}
header{display:flex;justify-content:space-between;align-items:center}h1{font:900 24px Impact,system-ui;letter-spacing:1px;margin:0}
.bal{color:var(--gold);font-weight:700}
button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:12px;background:var(--gold);color:#241a00}
button:disabled{opacity:.45}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}
.box{background:var(--card);border-radius:14px;padding:14px;text-align:center}
.box b{display:block;font-size:40px}.box button{width:100%;margin-top:8px}
.it{flex:0 0 90px;height:110px;display:flex;flex-direction:column;justify-content:center;align-items:center;font-size:36px;border-bottom:5px solid}
.it small{font-size:12px}
#msg{text-align:center;min-height:24px;margin:10px 0}
nav{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:var(--bg)}
nav button{flex:1;background:var(--card);color:var(--ink)}
[hidden]{display:none!important}#field{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:12px 0}#field button{aspect-ratio:1;background:var(--card);color:var(--ink);font-size:26px;padding:0;opacity:1}#mines input,#mines select,#mines>button{font:inherit;width:100%;margin-top:8px;padding:10px;border-radius:10px}.mute{color:var(--mute);font-size:13px}
header{gap:8px}header h1{flex:1;font-size:20px}header h1 span{color:var(--gold);display:block;font-size:13px}
header button{padding:8px 10px;background:#7b2d9b;color:#fff}#ava{border-radius:50%;width:40px;height:40px;padding:0}
.game{aspect-ratio:3/4;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;text-align:left;border-radius:18px;font-size:21px;color:#fff;background:radial-gradient(circle at 50% 35%,#fff5,transparent 55%),linear-gradient(var(--c),#140f33)}
.game i{font-style:normal;font-size:72px;margin:auto}
nav{border-radius:24px 24px 0 0;background:#24102b}nav button{font-size:13px;padding:12px 4px;background:none}nav button.on{background:#6a2c80}
.reel{position:relative;overflow:hidden;background:var(--card);border-radius:14px;margin-top:8px;height:90px}.strip{display:flex;position:absolute;left:0}.reel .it{height:90px}.mark{position:absolute;left:50%;top:0;bottom:0;width:2px;background:var(--gold)}
.game small{font-size:15px;color:var(--gold)}button.alt{background:var(--card);color:var(--ink)}#opts{display:flex;gap:6px;margin-top:10px}#opts button{flex:1;padding:10px 0}
.drops{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:13px}
#reels .reel{height:56px;margin-top:4px}#reels .it{height:56px;font-size:22px;line-height:1.1;border-bottom-width:3px}#reels .it small{font-size:10px}
#case h2{margin:8px 0;font-size:18px}#case>.alt{padding:6px 12px}#msg{margin:6px 0;font-size:13px}#case #opts{margin-top:6px}
#won{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px}#won button{padding:8px 4px;font-size:13px}
</style></head><body>
<header><h1>🎃 VINOR<span> HALLOWEEN</span></h1><span class="bal">⭐ <span id="bal"></span></span>
<button disabled title="Недоступно: зірки віртуальні">Поповнити</button><button id="ava" aria-label="Профіль" onclick="tab('inv')">👤</button></header>
<section id="menu"><h2>Ігри</h2><div class="grid"><button class="game" style="--c:#d35400" onclick="tab('shop')"><i>🎁</i>Кейси</button><button class="game" style="--c:#5b1a8b" onclick="tab('mines')"><i>💣</i>Міни</button><button class="game" style="--c:#8b1a1a" onclick="tab('bon')"><i>⭐</i>Бонуси</button><button class="game" style="--c:#2f6b1f" onclick="tab('inv')"><i>🎒</i>Інвентар</button></div></section>
<section id="shop" hidden>
<div class="grid" id="cases"></div>
<div id="case" hidden>
<button class="alt" onclick="pickCase(null)">‹ Назад</button><h2 id="ctitle"></h2>
<div id="reels"></div><div id="msg"></div><div id="won"></div>
<button id="open" style="width:100%"></button>
<div id="opts"><button id="x1" class="alt" onclick="setX(1)">x1</button><button id="x2" class="alt" onclick="setX(2)">x2</button><button id="x3" class="alt" onclick="setX(3)">x3</button><button id="x4" class="alt" onclick="setX(4)">x4</button><button id="x5" class="alt" onclick="setX(5)">x5</button><button id="fast" class="alt" aria-label="Швидкий прокрут" onclick="setFast()">⚡</button></div>
<h2>Що може випасти</h2><div class="drops" id="drops"></div>
</div>
</section>
<section id="bon" hidden><h2>Бонуси</h2>
<p>Щоденний подарунок</p><p>Раз на 24 години</p><button id="daily" style="width:100%">Забрати +2 ⭐</button>
<h2>Завдання</h2><p>Відкрий 3 кейси: <span id="prog"></span></p><button id="task">Забрати 5 ⭐</button></section>
<section id="inv" hidden><h2 id="who">Профіль</h2><div class="grid"><button disabled>Поповнити</button><button disabled>Вивести</button></div><p class="mute">Недоступно: зірки та подарунки в грі віртуальні.</p><p>Інвентар</p><button id="all" style="width:100%">Продати все</button><div class="grid" id="items"></div></section>
<section id="mines" hidden>
<label>Ставка<input id="bet" type="number" min="5" value="5"></label>
<label>Кількість мін<select id="mc"><option>3</option><option>4</option><option>5</option><option>7</option><option>10</option></select></label>
<div id="field"></div><div id="info">Натисни «Почати»</div><button id="play">Почати</button>
</section>
<p class="mute">Зірки ігрові, це не Telegram Stars: їх не можна купити чи вивести.</p>
<nav><button id="n-menu" onclick="tab('menu')">Ігри</button><button id="n-shop" onclick="tab('shop')">Кейси</button><button id="n-bon" onclick="tab('bon')">Бонуси</button></nav>
<script>
const tg=window.Telegram&&Telegram.WebApp;if(tg){tg.ready();tg.expand()}
const $=id=>document.getElementById(id);let S,busy=false;
const SID=localStorage.vinor_sid||(localStorage.vinor_sid=Math.random().toString(36).slice(2));
let D={bal:0,inv:[],day:'',opened:0,task:false};
try{D=JSON.parse(localStorage.vinor6)||D}catch(e){}
let G=D.mine||null;
async function call(a,extra={}){
 const u=tg&&tg.initDataUnsafe&&tg.initDataUnsafe.user;
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a,extra,id:u?u.id:SID,name:u?u.first_name:'Гравець',seed:D})});
 const data=await res.json();
 D={bal:data.bal,inv:data.inv,day:data.day,last:data.last,opened:data.opened,task:data.task,admin5k:data.admin5k,t5000:data.t5000,mine:data.mine||null};
 G=D.mine;
 try{localStorage.vinor6=JSON.stringify(D)}catch(e){}
 return S=data;
}
const cell=i=>\`<div class="it" style="border-color:var(--gold)">\${S.I[i][0]}<small>\${S.I[i][1]}</small></div>\`;
function draw(){
 $('bal').textContent=S.bal;$('who').textContent='Профіль: '+S.name;
 $('cases').innerHTML=S.C.map((c,n)=>\`<button class="game" style="--c:#d35400" onclick="pickCase(\${n})"><i>\${c[1]}</i>\${c[0]}<small>\${c[2]} ⭐</small></button>\`).join('');
 $('cases').hidden=cur!==null;$('case').hidden=cur===null;
 for(let k=1;k<=5;k++)$('x'+k).className=k===count?'':'alt';$('fast').className=fast?'':'alt';
 if(cur!==null){const c=S.C[cur];$('ctitle').textContent=c[1]+' '+c[0];$('open').textContent='Відкрити за '+c[2]*count+' ⭐';$('open').disabled=busy||S.bal<c[2]*count;
  $('drops').innerHTML=c[3].map((p,i)=>p?\`<div class="box"><b>\${S.I[i][0]}</b>\${S.I[i][1]}<div>\${S.I[i][2]} ⭐</div><div class="mute">\${p}%</div></div>\`:'').join('')}
 $('items').innerHTML=S.inv.length?S.inv.map((i,n)=>\`<div class="box"><b>\${S.I[i][0]}</b>\${S.I[i][1]}<button onclick="sell(\${n})">Продати за \${S.I[i][2]}</button><button disabled>Вивести (недоступно)</button></div>\`).join(''):'<p>Тут поки порожньо. Відкрий перший кейс.</p>';
 $('prog').textContent=Math.min(S.opened,3)+' з 3';$('daily').disabled=Date.now()-(S.last||0)<864e5;
 $('all').disabled=!S.inv.length;$('all').textContent='Продати все за '+S.inv.reduce((t,i)=>t+S.I[i][2],0)+' ⭐';
 $('task').disabled=S.opened<3||S.task;
 const g=S.game,end=S.boom;
 $('field').innerHTML=Array.from({length:25},(_,i)=>\`<button aria-label="Клітинка \${i+1}" onclick="pick(\${i})">\${end&&end.includes(i)?'💣':(g&&g.open.includes(i))||end?'🎁':''}</button>\`).join('');
 $('bet').disabled=$('mc').disabled=!!g;$('play').textContent=g?(g.open.length?'Забрати '+g.cash+' ⭐':'Відкрий клітинку'):'Почати';
 $('info').textContent=S.text||(g?'Множник ×'+g.x+'. Шанс безпечної клітинки '+g.chance+'%':'Натисни «Почати»');
}
async function act(a,extra){if(busy)return;busy=true;const r=await call(a,extra);busy=false;if(r)draw()}
let cur=null,count=1,fast=false,won=[];
function showWon(){$('won').innerHTML=won.map((w,k)=>\`<button onclick="sellWon(\${k})">\${S.I[w][0]} Продати за \${S.I[w][2]} ⭐</button>\`).join('')+(won.length>1?\`<button style="grid-column:1/-1" onclick="sellWonAll()">Продати все за \${won.reduce((t,w)=>t+S.I[w][2],0)} ⭐</button>\`:'')}
async function sellWonAll(){if(busy)return;busy=true;for(const n of won.splice(0))await call('sellone',{n});busy=false;showWon();draw()}
async function sellWon(k){if(busy)return;busy=true;const n=won.splice(k,1)[0];await call('sellone',{n});busy=false;showWon();draw()}
function reels(list){$('reels').innerHTML=list.map((l,i)=>\`<div class="reel"><div class="strip" id="strip\${i}">\${l.map(cell).join('')}</div><div class="mark"></div></div>\`).join('')}
function idle(){const w=S.C[cur][3].map((p,i)=>p?i:-1).filter(i=>i>=0);reels(Array.from({length:count},()=>w.slice(0,5)));won=[];$('won').innerHTML='';$('msg').textContent=''}
function pickCase(n){if(busy)return;cur=n;if(n!==null)idle();draw()}
function setX(k){if(busy)return;count=k;idle();draw()}
function setFast(){if(busy)return;fast=!fast;draw()}
$('open').onclick=async()=>{
 if(busy||S.bal<S.C[cur][2]*count)return;busy=true;$('open').disabled=true;
 const wins=[],lists=[];
 for(let k=0;k<count;k++){await call('open',{n:cur});wins.push(S.win);lists.push(S.reel)}
 $('bal').textContent=S.bal;
 reels(lists);won=[];$('won').innerHTML='';const t=fast?.7:4;
 wins.forEach((w,i)=>{const el=$('strip'+i);el.offsetWidth;el.style.transition=\`transform \${t}s cubic-bezier(.1,.7,.1,1)\`;el.style.transform=\`translateX(\${($('reels').clientWidth||300)/2-(34*90+45)}px)\`});
 $('msg').textContent='Крутимо…';
 setTimeout(()=>{busy=false;won=wins.filter(w=>S.I[w][2]);showWon();$('msg').textContent='Випало: '+wins.map(w=>S.I[w][0]+' '+S.I[w][1]).join(', ');draw()},t*1000+100);
};
const sell=n=>act('sell',{n}),pick=n=>{if(S.game)act('pick',{n})};
$('daily').onclick=()=>act('daily');
$('all').onclick=()=>act('sellall');
$('task').onclick=()=>act('task');
$('play').onclick=()=>S.game?act('cash'):act('start',{bet:Math.floor(+$('bet').value),m:+$('mc').value});
async function tab(t){
 if(!busy)cur=null;
 for(const x of ['menu','shop','mines','inv','bon'])$(x).hidden=x!==t;
 for(const x of ['menu','shop','bon'])$('n-'+x).classList?.toggle('on',x===t);
 if(busy)return;
 if(await call('state'))draw();
}
tab('menu');
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(HTML);
  }

  if (req.method === 'POST' && url.pathname === '/api') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      let body = {};
      try {
        body = JSON.parse(raw || '{}');
      } catch (_) {}

      const a = body.a;
      const { n, bet, m } = body.extra || {};
      const id = String(body.id || 'guest');
      const D = getD(id, body.seed);
      let G = D.mine || null;
      const out = {};
      let act = a;

      if (act === 'open' && D.bal >= C[n][2]) {
        const w = C[n][3], win = roll(w);
        D.bal -= C[n][2];
        D.opened++;
        if (I[win][2]) D.inv.push(win);
        out.win = win;
        out.reel = Array.from({ length: 40 }, () => roll(w));
        out.reel[34] = win;
      } else if (act === 'sell' && n < D.inv.length) {
        D.bal += I[D.inv.splice(n, 1)[0]][2];
      } else if (act === 'sellone' && D.inv.includes(n)) {
        D.inv.splice(D.inv.lastIndexOf(n), 1);
        D.bal += I[n][2];
      } else if (act === 'sellall') {
        D.bal += D.inv.reduce((t, i) => t + I[i][2], 0);
        D.inv = [];
      } else if (act === 'task' && D.opened >= 3 && !D.task) {
        D.task = true;
        D.bal += 5;
      } else if (act === 'daily' && Date.now() - (D.last || 0) >= 864e5) {
        D.last = Date.now();
        D.bal += 2;
      } else if (act === 'start' && !G) {
        if (bet >= 5 && bet <= D.bal) {
          D.bal -= bet;
          const mines = new Set();
          while (mines.size < m) mines.add(Math.floor(Math.random() * 25));
          G = { bet, m, mines: [...mines], open: [] };
        } else {
          out.text = D.bal < 5 ? 'Потрібно щонайменше 5 ⭐. Забери бонус.' : 'Ставка від 5 до ' + D.bal;
        }
      } else if (act === 'pick' && G && !G.open.includes(n)) {
        if (G.mines.includes(n)) {
          out.boom = G.mines;
          out.text = 'Міна! Ставка згоріла.';
          G = null;
        } else {
          G.open.push(n);
          if (G.open.length === 25 - G.m) act = 'cash';
        }
      }

      if (act === 'cash' && G && G.open.length) {
        const w = Math.floor(G.bet * mult(G.open.length, G.m));
        D.bal += w;
        out.boom = G.mines;
        out.text = 'Забрано: ' + w;
        G = null;
      }

      if (G) {
        const x = mult(G.open.length, G.m);
        out.game = {
          open: G.open,
          x: x.toFixed(2),
          cash: Math.floor(G.bet * x),
          chance: Math.round(((25 - G.m - G.open.length) / (25 - G.open.length)) * 100)
        };
      }

      D.mine = G;

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ...out, ...D, I, C, name: body.name || 'Гравець' }));
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(PORT, '0.0.0.0');
