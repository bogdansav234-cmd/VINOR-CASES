const http = require('http');
const fs = require('fs');
const path = require('path');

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

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/') {
    const htmlPath = fs.existsSync(path.join(__dirname, 'public', 'index.html'))
      ? path.join(__dirname, 'public', 'index.html')
      : path.join(__dirname, 'index.html');
    if (!fs.existsSync(htmlPath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('index.html not found');
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return fs.createReadStream(htmlPath).pipe(res);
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
