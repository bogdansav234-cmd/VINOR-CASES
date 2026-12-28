import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const app = express();
const PORT = Number(process.env.PORT || 10000);
const BOT_TOKEN = process.env.BOT_TOKEN || "";
const DB_FILE = path.resolve(process.env.DB_FILE || "./db.json");

app.use(express.json({ limit: "32kb" }));

let db = { users: {} };
try {
  if (fs.existsSync(DB_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    if (parsed && typeof parsed === "object" && parsed.users) db = parsed;
  }
} catch (error) {
  console.error("Не вдалося прочитати db.json:", error.message);
}

function saveDb() {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_FILE);
}

function safeEqualHex(a, b) {
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

function verifyTelegramInitData(initData) {
  if (!BOT_TOKEN || !initData || typeof initData !== "string") return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  if (!hash || !Number.isFinite(authDate)) return null;
  if (Math.abs(Date.now() / 1000 - authDate) > 86400) return null;

  params.delete("hash");
  const checkString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const calculated = crypto.createHmac("sha256", secret).update(checkString).digest("hex");
  if (!safeEqualHex(calculated, hash)) return null;

  try {
    const user = JSON.parse(params.get("user") || "{}");
    if (!user.id) return null;
    return { id: String(user.id), name: String(user.first_name || "Гравець").slice(0, 64) };
  } catch {
    return null;
  }
}

const ITEMS = [
  ["🧸", "Ведмедик", 13], ["💝", "Серце", 13], ["🌹", "Роза", 21],
  ["🎁", "Подарунок", 21], ["🎂", "Торт", 43], ["💐", "Букет", 43],
  ["💍", "Кільце", 83], ["💎", "Алмаз", 83], ["🍭", "Lol Pop", 500],
  ["🎃", "Гарбуз", 7], ["👻", "Привид", 15], ["🦇", "Кажан", 38]
];
const CASES = [
  { name: "Фармкейс", icon: "🎃", items: [0, 9, 1, 10, 2] },
  { name: "Стартовий", icon: "👻", items: [1, 3, 10, 4, 5] },
  { name: "Неоновий", icon: "🦇", items: [2, 6, 7, 11, 8] },
  { name: "NFT кейс", icon: "🧛", items: [3, 5, 6, 7, 8] }
];

function getUser(req) {
  const telegramUser = verifyTelegramInitData(req.body?.initData);
  if (telegramUser) return telegramUser;
  if (BOT_TOKEN) return null; // У production не приймаємо підробленого користувача.
  return { id: "local-demo", name: "Гравець (демо)" };
}

function getData(user) {
  if (!db.users[user.id]) {
    db.users[user.id] = {
      name: user.name, bal: 5000, inv: [], opened: 0,
      task: false, lastDaily: 0, sequence: 0
    };
    saveDb();
  }
  const data = db.users[user.id];
  data.name = user.name || data.name;
  if (!Array.isArray(data.inv)) data.inv = [];
  return data;
}

app.post("/api", (req, res) => {
  try {
    const user = getUser(req);
    if (!user) return res.status(401).json({ error: "Не вдалося перевірити Telegram. Відкрий Mini App через свого бота." });
    const d = getData(user);
    const { action } = req.body || {};
    const result = {};

    if (action === "state") {
      // Повертаємо актуальний стан нижче.
    } else if (action === "open") {
      const caseIndex = Number(req.body.n);
      const count = Math.max(1, Math.min(5, Math.floor(Number(req.body.count) || 1)));
      if (!Number.isInteger(caseIndex) || !CASES[caseIndex]) {
        return res.status(400).json({ error: "Невідомий кейс." });
      }
      // Безкоштовна детермінована колекція: жодних ставок, випадкових шансів чи списання балансу.
      result.wins = [];
      for (let i = 0; i < count; i++) {
        const list = CASES[caseIndex].items;
        const itemIndex = list[d.sequence % list.length];
        d.sequence += 1;
        d.opened += 1;
        d.inv.push(itemIndex);
        result.wins.push(itemIndex);
      }
      if (d.opened >= 3) result.taskReady = true;
    } else if (action === "remove") {
      const index = Number(req.body.index);
      if (!Number.isInteger(index) || index < 0 || index >= d.inv.length) {
        return res.status(400).json({ error: "Предмет не знайдено." });
      }
      d.inv.splice(index, 1);
    } else if (action === "removeAll") {
      d.inv = [];
    } else if (action === "daily") {
      if (Date.now() - d.lastDaily < 86400000) {
        return res.status(400).json({ error: "Щоденний бонус уже отримано. Спробуй пізніше." });
      }
      d.lastDaily = Date.now();
      d.bal += 2;
    } else if (action === "task") {
      if (d.opened < 3 || d.task) return res.status(400).json({ error: "Завдання ще не готове." });
      d.task = true;
      d.bal += 5;
    } else if (action !== "state") {
      return res.status(400).json({ error: "Невідома дія." });
    }

    saveDb();
    res.json({
      bal: d.bal, inv: d.inv, opened: d.opened, task: d.task,
      lastDaily: d.lastDaily, name: d.name, items: ITEMS, cases: CASES, ...result
    });
  } catch (error) {
    console.error("API error:", error);
    res.status(500).json({ error: "Внутрішня помилка сервера." });
  }
});

const html = String.raw`<!doctype html>
<html lang="uk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>VINOR CASES</title><script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
:root{--bg:#120b14;--card:#2a1630;--ink:#fff3e6;--mute:#c4a99f;--gold:#ff8a1f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px system-ui,sans-serif;padding:16px 16px calc(80px + env(safe-area-inset-bottom))}
header{display:flex;justify-content:space-between;align-items:center;gap:8px}h1{font:900 20px Impact,system-ui;letter-spacing:1px;margin:0;flex:1}h1 span{color:var(--gold);display:block;font-size:13px}
.bal{color:var(--gold);font-weight:700}button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:12px;background:var(--gold);color:#241a00}button:disabled{opacity:.45}
header button{padding:8px 10px;background:#7b2d9b;color:#fff}#ava{border-radius:50%;width:40px;height:40px;padding:0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}.box{background:var(--card);border-radius:14px;padding:14px;text-align:center}.box b{display:block;font-size:40px}.box button{width:100%;margin-top:8px}
.game{aspect-ratio:3/4;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;text-align:left;border-radius:18px;font-size:21px;color:#fff;background:radial-gradient(circle at 50% 35%,#fff5,transparent 55%),linear-gradient(var(--c),#140f33)}
.game i{font-style:normal;font-size:72px;margin:auto}.game small{font-size:15px;color:var(--gold)}
#msg{text-align:center;min-height:24px;margin:6px 0;font-size:13px}.mute{color:var(--mute);font-size:13px}
nav{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;background:#24102b}
nav button{flex:1;font-size:13px;padding:12px 4px;background:none;color:var(--ink)}nav button.on{background:#6a2c80}
[hidden]{display:none!important}.reel{position:relative;overflow:hidden;background:var(--card);border-radius:14px;margin-top:8px;height:90px}.strip{display:flex;position:absolute;left:0}.it{flex:0 0 90px;height:90px;display:flex;flex-direction:column;justify-content:center;align-items:center;font-size:36px;border-bottom:5px solid var(--gold)}.it small{font-size:12px}.mark{position:absolute;left:50%;top:0;bottom:0;width:2px;background:var(--gold)}
#opts{display:flex;gap:6px;margin-top:10px}#opts button{flex:1;padding:10px 0}.alt{background:var(--card);color:var(--ink)}
#reels .reel{height:56px;margin-top:4px}#reels .it{height:56px;font-size:22px;line-height:1.1;border-bottom-width:3px}#reels .it small{font-size:10px}
#case h2{margin:8px 0;font-size:18px}.drops{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:13px}
#won{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px}#won button{padding:8px 4px;font-size:13px}
#field{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:12px 0}#field button{aspect-ratio:1;background:var(--card);color:var(--ink);font-size:26px;padding:0}
</style></head><body>
<header><h1>🎃 VINOR<span> HALLOWEEN</span></h1><span class="bal">⭐ <span id="bal">5000</span></span><button disabled title="Віртуальні бали">Поповнити</button><button id="ava" aria-label="Профіль" onclick="tab('inv')">👤</button></header>
<section id="menu"><h2>Ігри</h2><div class="grid">
<button class="game" style="--c:#d35400" onclick="tab('shop')"><i>🎁</i>Кейси</button>
<button class="game" style="--c:#5b1a8b" onclick="tab('puzzle')"><i>🧩</i>Пазл</button>
<button class="game" style="--c:#8b1a1a" onclick="tab('bon')"><i>⭐</i>Бонуси</button>
<button class="game" style="--c:#2f6b1f" onclick="tab('inv')"><i>🎒</i>Інвентар</button></div></section>
<section id="shop" hidden><div class="grid" id="cases"></div><div id="case" hidden>
<button class="alt" onclick="pickCase(null)">‹ Назад</button><h2 id="ctitle"></h2><div id="reels"></div><div id="msg"></div><div id="won"></div>
<button id="open" style="width:100%">Відкрити</button>
<div id="opts"><button id="x1" class="alt" onclick="setX(1)">x1</button><button id="x2" class="alt" onclick="setX(2)">x2</button><button id="x3" class="alt" onclick="setX(3)">x3</button><button id="x4" class="alt" onclick="setX(4)">x4</button><button id="x5" class="alt" onclick="setX(5)">x5</button></div>
<h2>Колекція кейса</h2><div class="drops" id="drops"></div></div></section>
<section id="bon" hidden><h2>Бонуси</h2><p>Щоденний подарунок · раз на 24 години</p><button id="daily" style="width:100%">Забрати +2 ⭐</button><h2>Завдання</h2><p>Збери 3 предмети: <span id="prog"></span></p><button id="task">Забрати 5 ⭐</button></section>
<section id="inv" hidden><h2 id="who">Профіль</h2><p class="mute">Зірки — лише віртуальні бали. Їх не можна купити, продати чи вивести.</p><p>Інвентар</p><button id="all" style="width:100%">Очистити інвентар</button><div class="grid" id="items"></div></section>
<section id="puzzle" hidden><h2>Пазл</h2><p>Знайди однакові символи. Це тренувальна гра без ставок і витрат балів.</p><div id="field"></div><p id="puzzleInfo">Відкрий дві клітинки.</p><button id="resetPuzzle" class="alt" style="width:100%">Нова гра</button></section>
<p class="mute">Ігрові бали та предмети є віртуальними й не мають грошової вартості.</p>
<nav><button id="n-menu" onclick="tab('menu')">Ігри</button><button id="n-shop" onclick="tab('shop')">Кейси</button><button id="n-bon" onclick="tab('bon')">Бонуси</button></nav>
<script>
const tg=window.Telegram&&window.Telegram.WebApp;if(tg){tg.ready();tg.expand()}
const $=id=>document.getElementById(id);let S=null,busy=false,cur=null,count=1,won=[];
async function call(action,extra={}) {
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra,initData:tg?tg.initData:''})});
 const data=await r.json();if(!r.ok)throw new Error(data.error||'Помилка запиту');S=data;return data;
}
function cell(i){const item=S.items[i];return '<div class="it">'+item[0]+'<small>'+item[1]+'</small></div>'}
function draw(){
 if(!S)return;$('bal').textContent=S.bal;$('who').textContent='Профіль: '+S.name;
 $('cases').innerHTML=S.cases.map((c,n)=>'<button class="game" style="--c:#d35400" onclick="pickCase('+n+')"><i>'+c.icon+'</i>'+c.name+'<small>Безкоштовно</small></button>').join('');
 $('cases').hidden=cur!==null;$('case').hidden=cur===null;
 for(let k=1;k<=5;k++)$('x'+k).className=k===count?'':'alt';
 if(cur!==null){const c=S.cases[cur];$('ctitle').textContent=c.icon+' '+c.name;$('open').textContent='Відкрити ×'+count;$('drops').innerHTML=c.items.map(i=>'<div class="box"><b>'+S.items[i][0]+'</b>'+S.items[i][1]+'</div>').join('')}
 $('items').innerHTML=S.inv.length?S.inv.map((i,n)=>'<div class="box"><b>'+S.items[i][0]+'</b>'+S.items[i][1]+'<button onclick="removeItem('+n+')">Прибрати</button></div>').join(''):'<p>Інвентар порожній. Відкрий безкоштовний кейс.</p>';
 $('prog').textContent=Math.min(S.opened,3)+' з 3';$('daily').disabled=Date.now()-S.lastDaily<86400000;
 $('all').disabled=!S.inv.length;$('task').disabled=S.opened<3||S.task;
}
function reels(wins){$('reels').innerHTML=wins.map((w,i)=>'<div class="reel"><div class="strip" id="strip'+i+'">'+Array.from({length:12},(_,j)=>cell(j===11?w:S.cases[cur].items[j%S.cases[cur].items.length])).join('')+'</div><div class="mark"></div></div>').join('')}
function pickCase(n){if(busy)return;cur=n;won=[];$('won').innerHTML='';$('msg').textContent='';draw()}
function setX(n){if(busy)return;count=n;draw()}
async function act(action,extra={}){if(busy)return;busy=true;try{await call(action,extra);draw()}catch(e){alert(e.message)}finally{busy=false}}
async function removeItem(index){await act('remove',{index})}
$('all').onclick=()=>act('removeAll');$('daily').onclick=()=>act('daily');$('task').onclick=()=>act('task');
$('open').onclick=async()=>{
 if(busy||cur===null)return;busy=true;$('open').disabled=true;
 try{
  const data=await call('open',{n:cur,count});
  reels(data.wins);
  data.wins.forEach((w,i)=>{const el=$('strip'+i);el.offsetWidth;el.style.transition='transform 1.4s cubic-bezier(.1,.7,.1,1)';el.style.transform='translateX(-'+(11*90-45)+'px)'});
  $('msg').textContent='Відкриваємо колекційні предмети…';
  setTimeout(()=>{won=data.wins;$('won').innerHTML=won.map(i=>'<div class="box">'+S.items[i][0]+' '+S.items[i][1]+'</div>').join('');$('msg').textContent='Отримано: '+won.map(i=>S.items[i][1]).join(', ');draw();busy=false},1550);
 }catch(e){busy=false;alert(e.message);draw()}
};
let puzzle={symbols:['🎃','👻','🦇','🍬','🕸️','🧛','🧟','🕯️'],cards:[],opened:[],matched:[]};
function newPuzzle(){puzzle.cards=[...puzzle.symbols,...puzzle.symbols].sort(()=>Math.random()-.5);puzzle.opened=[];puzzle.matched=[];drawPuzzle()}
function drawPuzzle(){
 $('field').innerHTML=puzzle.cards.map((v,i)=>'<button onclick="flip('+i+')" '+(puzzle.matched.includes(i)||puzzle.opened.includes(i)?'disabled':'')+'>'+(puzzle.matched.includes(i)||puzzle.opened.includes(i)?v:'?')+'</button>').join('');
 $('puzzleInfo').textContent='Знайдено пар: '+puzzle.matched.length/2+' з 8';
}
function flip(i){if(puzzle.opened.length>=2||puzzle.matched.includes(i)||puzzle.opened.includes(i))return;puzzle.opened.push(i);drawPuzzle();if(puzzle.opened.length===2){const [a,b]=puzzle.opened;if(puzzle.cards[a]===puzzle.cards[b]){puzzle.matched.push(a,b);puzzle.opened=[];drawPuzzle()}else setTimeout(()=>{puzzle.opened=[];drawPuzzle()},700)}}
$('resetPuzzle').onclick=newPuzzle;
async function tab(t){
 if(busy)return;
 for(const x of ['menu','shop','bon','inv','puzzle'])$(x).hidden=x!==t;
 for(const x of ['menu','shop','bon'])$('n-'+x).classList.toggle('on',x===t);
 if(t!=='shop')cur=null;
 try{await call('state');draw();if(t==='puzzle'&&!puzzle.cards.length)newPuzzle()}catch(e){$('msg').textContent=e.message}
}
tab('menu');
</script></body></html>`;

app.get("/", (_req, res) => res.type("html").send(html));
app.get("/health", (_req, res) => res.json({ ok: true, service: "VINOR CASES" }));
app.listen(PORT, "0.0.0.0", () => console.log(`VINOR CASES running on port ${PORT}`));
