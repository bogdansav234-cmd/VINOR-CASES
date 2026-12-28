const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_ID = Number(process.env.ADMIN_ID) || 0; // впишіть свій Telegram ID або задайте в Render Env
const BOT_TOKEN = process.env.BOT_TOKEN || ''; // опціонально для перевірки initData
const HTML_PATH = process.env.HTML_PATH || path.join(__dirname, 'public', 'index.html');
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const ITEMS = [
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

const CASES = [
  ['Фармкейс', '🎃', 7, [30, 0, 0, 0, 0, 0, 0, 0, 0, 70]],
  ['Стартовий', '👻', 15, [20, 20, 10, 10, 2, 2, 0.5, 0.5, 0, 35]],
  ['Неоновий', '🦇', 38, [17.5, 17.5, 21, 21, 9, 9, 0.5, 0.5, 0, 4]],
  ['NFT кейс', '🧛', 75, [0, 0, 16, 16, 20, 20, 12, 12, 1, 3]]
];

// Просте файлове сховище стану гравців (на Render Free диск ефемерний, для продакшену краще БД)
fs.mkdirSync(DATA_DIR, { recursive: true });
let db = {};
try {
  if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  }
} catch (_) {
  db = {};
}

function saveDb() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db), 'utf8');
  } catch (_) {}
}

function mult(k, m) {
  let x = 0.9;
  for (let i = 0; i < k; i++) x *= (25 - i) / (25 - m - i);
  const b = 0.9;
  return (x + b) / 2;
}

function roll(weights) {
  let r = Math.random() * 100;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return 9;
}

function verifyInitData(initData, botToken) {
  if (!botToken || !initData) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');
    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const computed = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
    if (!crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(computed, 'hex'))) {
      return null;
    }
    const userStr = params.get('user');
    return userStr ? JSON.parse(userStr) : null;
  } catch (_) {
    return null;
  }
}

function getPlayer(key, user, clientSeed) {
  if (!db[key]) {
    const base = clientSeed && typeof clientSeed === 'object' ? clientSeed : {};
    db[key] = {
      bal: Number.isFinite(Number(base.bal)) ? Number(base.bal) : 0,
      inv: Array.isArray(base.inv) ? base.inv.filter((i) => Number.isInteger(i) && i >= 0 && i < ITEMS.length) : [],
      day: typeof base.day === 'string' ? base.day : '',
      last: Number(base.last) || 0,
      opened: Number(base.opened) || 0,
      task: Boolean(base.task),
      admin5k: Boolean(base.admin5k),
      t5000: Boolean(base.t5000),
      mine: base.mine || null
    };
  }
  const d = db[key];
  const uid = user && Number(user.id);
  if (uid && uid === ADMIN_ID && !d.admin5k) {
    d.admin5k = true;
    d.bal += 5000;
  }
  if (!d.t5000) {
    d.t5000 = true;
    d.bal += 5000;
  }
  return d;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

function serveHtml(res) {
  const candidates = [
    HTML_PATH,
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'vinor.html')
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('index.html не знайдено. Покладіть HTML у public/index.html');
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('ok');
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return serveHtml(res);
  }

  if (req.method === 'POST' && url.pathname === '/api/call') {
    try {
      const body = await readJsonBody(req);
      const action = body.a;
      const params = body.params || {};
      const verifiedUser = verifyInitData(body.initData, BOT_TOKEN);
      const user = verifiedUser || (body.user && typeof body.user === 'object' ? body.user : null);
      const key = user && user.id ? `tg_${user.id}` : (body.sid ? `s_${String(body.sid).slice(0, 64)}` : 'guest');

      const d = getPlayer(key, user, body.localState);
      let g = d.mine || null;
      const out = {};
      let effectiveAction = action;

      const n = Number(params.n);
      const bet = Math.floor(Number(params.bet));
      const m = Number(params.m);

      if (effectiveAction === 'open' && Number.isInteger(n) && CASES[n] && d.bal >= CASES[n][2]) {
        const w = CASES[n][3];
        const win = roll(w);
        d.bal -= CASES[n][2];
        d.opened += 1;
        if (ITEMS[win][2]) d.inv.push(win);
        out.win = win;
        out.reel = Array.from({ length: 40 }, () => roll(w));
        out.reel[34] = win;
      } else if (effectiveAction === 'sell' && Number.isInteger(n) && n >= 0 && n < d.inv.length) {
        d.bal += ITEMS[d.inv.splice(n, 1)[0]][2];
      } else if (effectiveAction === 'sellone' && d.inv.includes(n)) {
        d.inv.splice(d.inv.lastIndexOf(n), 1);
        d.bal += ITEMS[n][2];
      } else if (effectiveAction === 'sellall') {
        d.bal += d.inv.reduce((t, i) => t + ITEMS[i][2], 0);
        d.inv = [];
      } else if (effectiveAction === 'task' && d.opened >= 3 && !d.task) {
        d.task = true;
        d.bal += 5;
      } else if (effectiveAction === 'daily' && Date.now() - (d.last || 0) >= 864e5) {
        d.last = Date.now();
        d.bal += 2;
      } else if (effectiveAction === 'start' && !g) {
        if (bet >= 5 && bet <= d.bal) {
          d.bal -= bet;
          const mines = new Set();
          while (mines.size < m) mines.add(Math.floor(Math.random() * 25));
          g = { bet, m, mines: [...mines], open: [] };
        } else {
          out.text = d.bal < 5 ? 'Потрібно щонайменше 5 ⭐. Забери бонус.' : 'Ставка від 5 до ' + d.bal;
        }
      } else if (effectiveAction === 'pick' && g && !g.open.includes(n)) {
        if (g.mines.includes(n)) {
          out.boom = g.mines;
          out.text = 'Міна! Ставка згоріла.';
          g = null;
        } else {
          g.open.push(n);
          if (g.open.length === 25 - g.m) effectiveAction = 'cash';
        }
      }

      if (effectiveAction === 'cash' && g && g.open.length) {
        const w = Math.floor(g.bet * mult(g.open.length, g.m));
        d.bal += w;
        out.boom = g.mines;
        out.text = 'Забрано: ' + w;
        g = null;
      }

      if (g) {
        const x = mult(g.open.length, g.m);
        out.game = {
          open: g.open,
          x: x.toFixed(2),
          cash: Math.floor(g.bet * x),
          chance: Math.round(((25 - g.m - g.open.length) / (25 - g.open.length)) * 100)
        };
      }

      d.mine = g;
      saveDb();

      return sendJson(res, 200, {
        ...out,
        bal: d.bal,
        inv: d.inv,
        day: d.day,
        last: d.last,
        opened: d.opened,
        task: d.task,
        admin5k: d.admin5k,
        t5000: d.t5000,
        mine: d.mine,
        I: ITEMS,
        C: CASES,
        name: user && user.first_name ? user.first_name : 'Гравець'
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad request' });
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`VINOR CASES listening on port ${PORT}`);
});
