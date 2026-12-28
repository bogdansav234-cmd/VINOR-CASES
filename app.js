
import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const app = express();
const PORT = process.env.PORT || 10000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

app.use(express.json({ limit: "32kb" }));

const DB_FILE = path.resolve("db.json");

let db = { users: {}, withdrawals: [] };

try {
  if (fs.existsSync(DB_FILE)) {
    const saved = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    db = {
      users: saved.users || {},
      withdrawals: saved.withdrawals || []
    };
  }
} catch (error) {
  console.error("Помилка бази даних:", error);
}

function saveDb() {
  const temp = DB_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(db, null, 2));
  fs.renameSync(temp, DB_FILE);
}

function verifyTelegram(initData) {
  if (!BOT_TOKEN || !initData) return null;

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");

    if (!hash) return null;

    params.delete("hash");

    const authDate = Number(params.get("auth_date"));

    if (!authDate || Date.now() / 1000 - authDate > 86400) {
      return null;
    }

    const checkString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");

    const secret = crypto
      .createHmac("sha256", "WebAppData")
      .update(BOT_TOKEN)
      .digest();

    const calculated = crypto
      .createHmac("sha256", secret)
      .update(checkString)
      .digest("hex");

    const a = Buffer.from(hash, "hex");
    const b = Buffer.from(calculated, "hex");

    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    return JSON.parse(params.get("user") || "null");
  } catch {
    return null;
  }
}

function getUser(id, profile = {}) {
  const key = String(id);

  if (!db.users[key]) {
    db.users[key] = {
      id: key,
      username: profile.username || "",
      first_name: profile.first_name || "",
      balance: 0,
      inventory: [],
      createdAt: Date.now()
    };

    saveDb();
  }

  return db.users[key];
}

function authenticate(req, res, next) {
  const telegramUser = verifyTelegram(req.body?.initData);

  if (!telegramUser?.id) {
    return res.status(401).json({
      error: "Відкрий застосунок через Telegram"
    });
  }

  req.user = getUser(telegramUser.id, telegramUser);
  next();
}

async function notifyAdmin(text) {
  if (!BOT_TOKEN || !ADMIN_CHAT_ID) return;

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: ADMIN_CHAT_ID,
          text
        })
      }
    );

    if (!response.ok) {
      console.error("Telegram notification failed");
    }
  } catch (error) {
    console.error("Telegram error:", error.message);
  }
}

const HTML = `<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VINOR CASES</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>

<style>
:root {
  --bg: #171226;
  --card: #241c3b;
  --gold: #ffcc4d;
  --text: #f3efff;
  --muted: #a99fc4;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  padding: 18px 14px 100px;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, sans-serif;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

h1 {
  font-size: 21px;
  margin: 0;
}

h1 small {
  display: block;
  font-size: 11px;
  color: var(--gold);
}

.balance {
  color: var(--gold);
  font-weight: bold;
  white-space: nowrap;
}

#message {
  text-align: center;
  min-height: 28px;
  padding: 10px 0;
  color: var(--gold);
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.card {
  background: var(--card);
  border: 1px solid #3c325c;
  padding: 16px 10px;
  border-radius: 16px;
  text-align: center;
}

.card .emoji {
  font-size: 43px;
  margin-bottom: 8px;
}

.card h3 {
  margin: 5px;
  font-size: 15px;
}

button {
  border: 0;
  border-radius: 10px;
  padding: 12px;
  font-weight: bold;
  font-size: 14px;
  cursor: pointer;
}

.gold {
  background: var(--gold);
  color: #241a00;
}

.card button {
  width: 100%;
  margin-top: 10px;
}

nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  gap: 8px;
  padding: 12px 10px calc(12px + env(safe-area-inset-bottom));
  background: var(--bg);
  border-top: 1px solid #3c325c;
}

nav button {
  flex: 1;
  background: var(--card);
  color: var(--muted);
}

nav button.active {
  background: var(--gold);
  color: #241a00;
}

section { display: none; }
section.active { display: block; }

.inventory {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.item {
  background: var(--card);
  border: 1px solid #3c325c;
  border-radius: 12px;
  padding: 14px;
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

input {
  width: 100%;
  padding: 14px;
  background: var(--card);
  color: white;
  border: 1px solid #3c325c;
  border-radius: 10px;
  margin-bottom: 10px;
}

.full { width: 100%; }
</style>
</head>

<body>

<header>
  <h1>VINOR CASES<small>TELEGRAM MINI APP</small></h1>
  <div class="balance"><span id="balance">0</span> ⭐</div>
</header>

<div id="message"></div>

<section id="shop" class="active">
  <h3>🎁 Магазин</h3>
  <div class="grid">
    <div class="card">
      <div class="emoji">🎁</div>
      <h3>Подарунок</h3>
      <button class="gold" onclick="showInfo()">Деталі</button>
    </div>
    <div class="card">
      <div class="emoji">💝</div>
      <h3>Серце</h3>
      <button class="gold" onclick="showInfo()">Деталі</button>
    </div>
    <div class="card">
      <div class="emoji">🌹</div>
      <h3>Роза</h3>
      <button class="gold" onclick="showInfo()">Деталі</button>
    </div>
    <div class="card">
      <div class="emoji">💎</div>
      <h3>Алмаз</h3>
      <button class="gold" onclick="showInfo()">Деталі</button>
    </div>
  </div>
</section>

<section id="inventory">
  <h3>🎒 Мій інвентар</h3>
  <div class="inventory" id="inventory-list"></div>
</section>

<section id="withdraw">
  <h3>📦 Заявки</h3>
  <input id="nickname" placeholder="Твій нік у Telegram">
  <button class="gold full" onclick="submitRequest()">
    Подати заявку
  </button>
</section>

<nav>
  <button class="active" onclick="openTab('shop',this)">Магазин</button>
  <button onclick="openTab('inventory',this)">Інвентар</button>
  <button onclick="openTab('withdraw',this)">Вивід</button>
</nav>

<script>
const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

let user = null;
let inventory = [];

function message(text) {
  document.getElementById("message").textContent = text;
}

function openTab(name, button) {
  document.querySelectorAll("section").forEach(section => {
    section.classList.toggle("active", section.id === name);
  });

  document.querySelectorAll("nav button").forEach(b => {
    b.classList.remove("active");
  });

  button.classList.add("active");

  if (name === "inventory") renderInventory();
}

async function api(url, data = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...data,
      initData: tg?.initData || ""
    })
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Помилка сервера");
  }

  return result;
}

async function init() {
  try {
    const data = await api("/api/init");

    user = data.user;
    inventory = data.inventory;

    document.getElementById("balance").textContent = user.balance;

    renderInventory();
  } catch (error) {
    message(error.message);
  }
}

function renderInventory() {
  const list = document.getElementById("inventory-list");
  list.replaceChildren();

  if (!inventory.length) {
    const empty = document.createElement("div");
    empty.className = "item";
    empty.textContent = "Інвентар порожній";
    list.appendChild(empty);
    return;
  }

  inventory.forEach(item => {
    const div = document.createElement("div");
    div.className = "item";
    div.textContent = item.emoji + " " + item.name;
    list.appendChild(div);
  });
}

function showInfo() {
  message("Магазин подарунків. Покупки поки не підключені.");
}

async function submitRequest() {
  const nickname = document.getElementById("nickname").value.trim();

  if (!nickname) {
    message("Введи нікнейм Telegram");
    return;
  }

  try {
    const data = await api("/api/withdraw", { nickname });
    message(data.message);
  } catch (error) {
    message(error.message);
  }
}

init();
</script>
</body>
</html>`;

app.get("/", (req, res) => {
  res.type("html").send(HTML);
});

app.post("/api/init", authenticate, (req, res) => {
  const user = req.user;

  res.json({
    user: {
      id: user.id,
      username: user.username,
      first_name: user.first_name,
      balance: user.balance
    },
    inventory: user.inventory
  });
});

app.post("/api/withdraw", authenticate, async (req, res) => {
  const nickname = String(req.body.nickname || "").trim();

  if (!nickname || nickname.length > 64) {
    return res.status(400).json({
      error: "Некоректний нікнейм"
    });
  }

  if (!req.user.inventory.length) {
    return res.status(400).json({
      error: "Інвентар порожній"
    });
  }

  const request = {
    id: crypto.randomUUID(),
    userId: req.user.id,
    nickname,
    status: "pending",
    createdAt: Date.now()
  };

  db.withdrawals.push(request);
  saveDb();

  await notifyAdmin(
    "📦 Нова заявка VINOR CASES\n" +
    "ID: " + request.id + "\n" +
    "Користувач: " + nickname
  );

  res.json({
    message: "Заявку створено!"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("VINOR CASES запущено на порту " + PORT);
});
