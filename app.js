import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;
const PORT = process.env.PORT || 3000;

if (!BOT_TOKEN || !ADMIN_CHAT_ID) {
  console.error('Задайте BOT_TOKEN та ADMIN_CHAT_ID');
  process.exit(1);
}

const ITEMS = [
  ["🧸", "Ведмедик", 13], ["💝", "Серце", 13], ["🌹", "Роза", 21], ["🎁", "Подарунок", 21],
  ["🎂", "Торт", 43], ["💐", "Букет", 43], ["💍", "Кільце", 83], ["💎", "Алмаз", 83],
  ["🍭", "Lol Pop", 500], ["✖️", "Порожньо", 0]
];

const DB_FILE = path.resolve('./db.json');
let db = { users: {}, payments: {}, withdrawals: [] };
if (fs.existsSync(DB_FILE)) {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch {}
}
const saveDb = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

function getUser(u) {
  const id = String(u.id);
  if (!db.users[id]) {
    db.users[id] = {
      id: u.id, username: u.username || '', first_name: u.first_name || '', last_name: u.last_name || '',
      bal: 0, inv: [], opened: 0, task: false, lastDaily: 0
    };
  } else {
    db.users[id].username = u.username || '';
    db.users[id].first_name = u.first_name || '';
    db.users[id].last_name = u.last_name || '';
  }
  return db.users[id];
}

function verifyInitData(initData) {
  if (!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const checkString = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const calcHash = crypto.createHmac('sha256', secret).update(checkString).digest('hex');
  if (calcHash !== hash) return null;
  const userStr = params.get('user');
  return userStr ? JSON.parse(userStr) : null;
}

async function tgApi(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return r.json();
}

function formatWithdrawalMessage(reqItem) {
  const statusMap = {
    pending: '⏳ Очікує',
    approved: '✅ Видано',
    rejected: '❌ Відхилено (подарунок повернуто)'
  };
  return [
    `🎁 Заявка #${reqItem.id}`,
    `Статус: ${statusMap[reqItem.status] || reqItem.status}`,
    `Юзернейм: ${reqItem.username ? '@' + reqItem.username : 'немає'}`,
    `Нік: ${reqItem.nick}`,
    `ID: ${reqItem.userId}`,
    `Подарунок: ${reqItem.itemEmoji} ${reqItem.itemName} (${reqItem.price} ⭐)`
  ].join('\n');
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!doctype html><html lang="uk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>VINOR CASES</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
:root{--bg:#171226;--card:#241c3b;--ink:#f3efff;--mute:#a99fc4;--gold:#ffcc4d;--ok:#22c55e;--bad:#ef4444}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px system-ui,sans-serif;padding:16px 16px calc(84px+env(safe-area-inset-bottom))}
header{display:flex;justify-content:space-between;align-items:center;gap:8px}
h1{font:900 20px Impact,system-ui;letter-spacing:1px;margin:0;flex:1}
h1 span{color:var(--gold);display:block;font-size:13px}
.bal{color:var(--gold);font-weight:700;white-space:nowrap}
button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:12px;background:var(--gold);color:#241a00;cursor:pointer}
button:disabled{opacity:.45;cursor:not-allowed}
header button{padding:8px 10px;background:#6c63f5;color:#fff}
#ava{border-radius:50%;width:40px;height:40px;padding:0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}
.box{background:var(--card);border-radius:14px;padding:14px;text-align:center}
.box b{display:block;font-size:40px}.box button{width:100%;margin-top:8px}
.it{flex:0 0 90px;height:110px;display:flex;flex-direction:column;justify-content:center;align-items:center;font-size:36px;border-bottom:5px solid var(--gold)}
.it small{font-size:12px}
#msg{text-align:center;min-height:24px;margin:6px 0;font-size:13px}
nav{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;padding:12px 16px calc(12px+env(safe-area-inset-bottom));background:#171226;border-top:1px solid #3c325c}
nav button{flex:1;background:#241c3b;color:var(--mute);border:1px solid #3c325c}
nav button.active{background:var(--gold);color:#241a00;border-color:var(--gold)}
section{display:none}section.active{display:block}
.list{display:flex;flex-direction:column;gap:8px;margin-top:10px}
.row{background:var(--card);padding:10px 14px;border-radius:10px;display:flex;justify-content:space-between;align-items:center}
</style></head><body>
<header>
  <h1>VINOR CASES<span>Telegram Mini App</span></h1>
  <button id="ava">☺</button>
  <div class="bal"><span id="bal">0</span> ⭐</div>
</header>
<div id="msg"></div>

<section id="s-shop" class="active">
  <div class="grid">
    <div class="box"><b>🎁</b><button onclick="openCase(13)">13 ⭐</button></div>
    <div class="box"><b>💝</b><button onclick="openCase(21)">21 ⭐</button></div>
  </div>
</section>

<section id="s-inv"><div class="list" id="inv-list"></div></section>
<section id="s-withdraw">
  <input type="text" id="w-nick" placeholder="Твій нік у ТГ" style="width:100%;padding:10px;margin-bottom:8px;border-radius:8px;border:1px solid #3c325c;background:#171226;color:#f3efff">
  <button onclick="withdraw()" style="width:100%">Подати заявку</button>
</section>

<nav>
  <button class="active" onclick="tab('shop')">Магазин</button>
  <button onclick="tab('inv')">Інвентар</button>
  <button onclick="tab('withdraw')">Вивід</button>
</nav>

<script>
let user = null, items = [];
const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

async function init() {
  const r = await fetch('/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData: tg?.initData || '' })
  });
  if (r.ok) {
    const d = await r.json();
    user = d.user;
    items = d.inv;
    document.getElementById('bal').textContent = user.bal;
    if (user.first_name) document.getElementById('ava').textContent = user.first_name[0];
    renderInv();
  }
}

function tab(t) {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.textContent.toLowerCase() === t));
  document.querySelectorAll('section').forEach(s => s.classList.toggle('active', s.id === 's-' + t));
  if (t === 'inv') renderInv();
}

async function openCase(cost) {
  const r = await fetch('/open', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cost, initData: tg?.initData || '' })
  });
  const d = await r.json();
  if (d.error) {
    document.getElementById('msg').textContent = d.error;
    return;
  }
  document.getElementById('bal').textContent = d.bal;
  document.getElementById('msg').textContent = 'Випало: ' + d.item[1];
}

function renderInv() {
  const list = document.getElementById('inv-list');
  list.innerHTML = items.length ? '' : '<div class="row">Поки порожньо</div>';
  items.forEach(it => {
    const div = document.createElement('div');
    div.className = 'row';
div.innerHTML = '<span>${it[0]}</span><span>${it[1]}</span><span>${it[2]}</span>';
    list.appendChild(div);
  });
}

async function withdraw() {
  const nick = document.getElementById('w-nick').value.trim();
  if (!nick) {
    alert('Введіть нікнейм!');
    return;
  }
  const r = await fetch('/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nick, initData: tg?.initData || '' })
  });
  const d = await r.json();
  alert(d.message || d.error);
}

init();
</script></body></html>`);
});

app.post('/init', (req, res) => {
  const u = verifyInitData(req.body.initData) || { id: 123456, first_name: 'Демо', username: 'demo' };
  const data = getUser(u);
  res.json({ user: data, inv: data.inv });
});

app.post('/open', (req, res) => {
  const u = verifyInitData(req.body.initData) || { id: 123456 };
  const data = getUser(u);
  const cost = Number(req.body.cost) || 0;
  const valid = cost === 13 || cost === 21 || cost === 43 || cost === 83 || cost === 500;
  if (!valid) return res.status(400).json({ error: 'Невірний кейс' });
  if (data.bal < cost) return res.status(400).json({ error: 'Недостатньо зірок' });
  data.bal -= cost;
  let s = 0, p = Math.random() * 1000;
  let idx = 0;
  ITEMS.forEach((it, i) => {
    s += (500 / Math.pow(it[2] || 1, 1.5));
    if (p <= s && !idx) idx = i;
  });
  if (!idx) idx = ITEMS.length - 1;
  const win = ITEMS[idx];
  data.inv.push(win);
  data.opened++;
  saveDb();
  tgApi('sendMessage', { chat_id: ADMIN_CHAT_ID, text: `Офер: ${win[1]} (${win[2]}*) для @${data.username}` }).catch(() => {});
  res.json({ bal: data.bal, item: win });
});

app.post('/withdraw', (req, res) => {
  const u = verifyInitData(req.body.initData) || { id: 123456, username: '' };
  const data = getUser(u);
  const nick = String(req.body.nick || '').trim();
  if (data.inv.length === 0) return res.status(400).json({ error: 'Інвентар порожній' });
  const item = data.inv.pop();
  saveDb();
  const reqItem = { id: db.withdrawals.length + 1, userId: data.id, username: u.username, nick, itemEmoji: item[0], itemName: item[1], price: item[2], status: 'pending' };
  db.withdrawals.push(reqItem);
  saveDb();
  tgApi('sendMessage', { chat_id: ADMIN_CHAT_ID, text: formatWithdrawalMessage(reqItem) }).catch(() => {});
  res.json({ message: 'Заявку на вивід подано!' });
});

app.listen(PORT, '0.0.0.0', () => console.log(`Слухаю порт ${PORT}`));
