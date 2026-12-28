
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const app = express();

const PORT = process.env.PORT || 10000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

app.use(express.json({ limit: '32kb' }));

const DB_FILE = path.resolve('./db.json');

let db = {
  users: {},
  withdrawals: []
};

if (fs.existsSync(DB_FILE)) {
  try {
    const loaded = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    db = {
      users: loaded.users || {},
      withdrawals: loaded.withdrawals || []
    };
  } catch (error) {
    console.error('Помилка читання db.json:', error);
  }
}

function saveDb() {
  try {
    const temp = DB_FILE + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(db, null, 2));
    fs.renameSync(temp, DB_FILE);
  } catch (error) {
    console.error('Помилка збереження бази:', error);
  }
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

    const checkString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    const secret = crypto
      .createHmac('sha256', 'WebAppData')
      .update(BOT_TOKEN)
      .digest();

    const calculatedHash = crypto
      .createHmac('sha256', secret)
      .update(checkString)
      .digest('hex');

    const received = Buffer.from(hash, 'hex');
    const calculated = Buffer.from(calculatedHash, 'hex');

    if (
      received.length !== calculated.length ||
      !crypto.timingSafeEqual(received, calculated)
    ) {
      return null;
    }

    const userStr = params.get('user');

    return userStr ? JSON.parse(userStr) : null;

  } catch (error) {
    console.error('Помилка перевірки Telegram:', error);
    return null;
  }
}

function formatWithdrawalMessage(reqItem) {
  const statusMap = {
    pending: '⏳ Очікує',
    approved: '✅ Видано',
    rejected: '❌ Відхилено (подарунок повернуто)'
  };

  return [
    `📦 Заявка #${reqItem.id}`,
    `Статус: ${statusMap[reqItem.status] || reqItem.status}`,
    `Юзернейм: ${reqItem.username ? '@' + reqItem.username : 'немає'}`,
    `Нік: ${reqItem.nick}`,
    `ID: ${reqItem.userId}`,
    `Подарунок: ${reqItem.itemEmoji}${reqItem.itemName}`
  ].join('\n');
}

app.get('/', (req, res) => {
  res.send('VINOR CASES — сервер працює!');
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`VINOR CASES запущено на порту ${PORT}`);
});
