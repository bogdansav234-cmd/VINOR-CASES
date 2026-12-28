import express from 'express';
import crypto from 'crypto'; import fs from 'fs';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 10000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_chat_id;

app.use(express.json({ limit: '32kb' }));

const DB_FILE = path.resolve('./db.json');
let db = { users: {}, withdrawals: [] };

if (fs.existsSync(DB_FILE)) {
 try {
 db = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')); } catch {}
}

function saveDb() {
 try {
 const temp = DB_FILE + '.tmp';
 fs.writeFileSync(temp, JSON.stringify(db, null, 2));
 fs.renameSync(temp, DB_FILE);
 } catch {}
}

function getUser(id, profile = {}) {
 const key = String(id);
 if (!db.users[key]) {
 db.users[key] = {
 id: key,
 username: profile.username || '',
 first_name: profile.first_name || '',
 balance: 0,
 inventory: [],
 createdAt: Date.now()
 };
 saveDb();
 }
 return db.users[key];
}

function verifyInitData(initData) {
 if (!BOT_TOKEN || !initData) return null;
 try {
 const params = new URLSearchParams(initData);
 const hash = params.get('hash');
 if (!hash) return null;
 params.delete('hash');
 const checkString = [...params.entries()].sortedBy(([a], [b]) => a.localeCompare(b))
 .map(([key, value]) => `${key}=${value}`) .join('\n'); const secret = crypto.createHmac('sha256', 'WebAppData') .update(BOT_TOKEN).digest();  const calculatedHash = crypto.createHmac('sha256', secret) .update(checkString) .digest('hex'); if (calculatedHash !== hash) return null; const userStr = params.get('user'); return userStr ? JSON.parse(userStr) : null; } catch { return null; } } }  function formatWithdrawalMessage(reqItem) { const statusMap = { pending: '⏳ Очікує', approved: '✅ Видано', rejected: ' Відхилено (подарунок повернуто)' }; return [ `📦 Заявка #${reqItem.id}`,
 `Статус: ${statusMap[reqItem.status] \vert{}\vert{} reqItem.status}`, `Юзернейм: ${reqItem.username ? '@' + reqItem.username : 'немає'}`,
 `Нік: ${reqItem.nick}`, `ID: ${reqItem.userId}`,
 `Подарунок: ${reqItem.itemEmoji}${reqItem.itemName}`
 ].join('\n');
}

app.get('/', (req, res) => {
 res.send(`<!DOCTYPE html>
<html lang="uk">
<head>
 <meta charset="UTF-8">
 <meta name="viewport" content="width=device-width, initial-scale=1.0">
 <title>VINOR CASES</title>
 <script src="https://telegram.org/js/telegram-web-app.js"></script>
 <style>
 :root {
 --bg: #171226;
 --card: #241c3b;
 --ink: #ffe3ff;
 --gold: #ffcc4d;
 --muted: #a99fc4;
 }
 * { box-sizing: border-box; }
 body { margin: 0; padding: 18px 14px 100px; background: var(--bg); color: var(--ink); font-family: system-ui, sans-serif; }
 h1 { font-size: 21px; margin: 0; }
 h1 small { display: block; font-size: 11px; color: var(--gold); }
 .balance { color: var(--gold); font-weight: bold; white-space: nowrap; }
 .message { text-align: center; min-height: 24px; padding: 18px 0; color: var(--gold); }
 .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
 .card { background: var(--card); border: 1px solid #3c325c; border-radius: 12px; padding: 14px; display: flex; justify-content: space-between; gap: 8px; }
 input { width: 100%; padding: 14px; background: var(--card); color: white; border: 1px solid #3c325c; border-radius: 10px; margin-bottom: 10px; }
 .full { width: 100%; }
 </style>
</head>
<body>
<header>
<h1>VINOR CASES<small>TELEGRAM MINI APP</small></h1>
 <div id="message"></div>
 <section id="s-shop" class="active">
