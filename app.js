import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const app = express();
const PORT = Number(process.env.PORT) || 10000;
const BOT_TOKEN = process.env.BOT_TOKEN || "";
const DB_FILE = path.join(process.cwd(), "db.json");

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

const ITEMS = [
  { id: "bear", icon: "🧸", name: "Ведмедик" },
  { id: "heart", icon: "💝", name: "Серце" },
  { id: "rose", icon: "🌹", name: "Роза" },
  { id: "gift", icon: "🎁", name: "Подарунок" },
  { id: "cake", icon: "🎂", name: "Торт" },
  { id: "bouquet", icon: "💐", name: "Букет" },
  { id: "ring", icon: "💍", name: "Кільце" },
  { id: "diamond", icon: "💎", name: "Алмаз" },
  { id: "lollipop", icon: "🍭", name: "Lol Pop" }
];

const CASES = [
  { id: "farm", name: "Фармкейс", icon: "🎃", description: "Почни свою колекцію", reward: "bear" },
  { id: "start", name: "Стартовий", icon: "👻", description: "Перші подарунки", reward: "heart" },
  { id: "neon", name: "Неоновий", icon: "🦇", description: "Яскравий предмет", reward: "diamond" },
  { id: "nft", name: "NFT кейс", icon: "🧛", description: "Особливий предмет", reward: "lollipop" }
];

function loadDb() {
  try {
    if (!fs.existsSync(DB_FILE)) return { users: {} };
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    if (!parsed || typeof parsed !== "object" || !parsed.users) return { users: {} };
    return parsed;
  } catch (error) {
    console.error("Не вдалося прочитати db.json:", error.message);
    return { users: {} };
  }
}

let db = loadDb();

function saveDb() {
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tempFile, DB_FILE);
}

function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" ||
      !/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b)) return false;
  const aa = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function verifyTelegramInitData(initData) {
  if (!BOT_TOKEN) return { ok: false, reason: "BOT_TOKEN не налаштовано на сервері." };
  if (typeof initData !== "string" || !initData) return { ok: false, reason: "Немає Telegram initData." };

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  if (!receivedHash) return { ok: false, reason: "У initData немає hash." };

  params.delete("hash");
  const entries = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([key, value]) => `${key}=${value}`).join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const calculatedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  if (!safeEqualHex(calculatedHash, receivedHash)) {
    return { ok: false, reason: "Не вдалося перевірити Telegram initData." };
  }

  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > 86400) {
    return { ok: false, reason: "Telegram initData застаріло. Перезапусти застосунок." };
  }

  let user;
  try {
    user = JSON.parse(params.get("user") || "null");
  } catch {
    return { ok: false, reason: "Некоректні дані користувача Telegram." };
  }
  if (!user || !Number.isSafeInteger(Number(user.id))) {
    return { ok: false, reason: "Не знайдено Telegram ID." };
  }
  return { ok: true, user };
}

function getUser(userInfo) {
  const id = String(userInfo.id);
  if (!db.users[id]) {
    db.users[id] = {
      id,
      name: String(userInfo.first_name || "Гравець").slice(0, 64),
      balance: 5000,
      inventory: [],
      opened: 0,
      taskClaimed: false,
      lastDaily: null,
      createdAt: new Date().toISOString()
    };
    saveDb();
  } else {
    db.users[id].name = String(userInfo.first_name || db.users[id].name || "Гравець").slice(0, 64);
    if (!Array.isArray(db.users[id].inventory)) db.users[id].inventory = [];
    if (!Number.isFinite(db.users[id].balance)) db.users[id].balance = 5000;
  }
  return db.users[id];
}

function publicState(user) {
  return {
    ok: true,
    name: user.name,
    balance: user.balance,
    inventory: user.inventory,
    opened: user.opened,
    taskClaimed: user.taskClaimed,
    lastDaily: user.lastDaily,
    items: ITEMS,
    cases: CASES
  };
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "VINOR CASES" }));

app.post("/api", (req, res) => {
  try {
    const { action, initData, caseId, itemId } = req.body || {};
    const auth = verifyTelegramInitData(initData);
    if (!auth.ok) return res.status(401).json({ ok: false, error: auth.reason });

    const user = getUser(auth.user);

    if (action === "state") {
      return res.json(publicState(user));
    }

    if (action === "open") {
      const selectedCase = CASES.find(item => item.id === caseId);
      if (!selectedCase) return res.status(400).json({ ok: false, error: "Такого кейса не існує." });

      // Безкоштовна колекційна механіка: нагорода заздалегідь визначена,
      // немає ставок, випадкових шансів або обміну предметів на валюту.
      const reward = ITEMS.find(item => item.id === selectedCase.reward);
      const inventoryEntry = {
        uid: crypto.randomUUID(),
        itemId: reward.id,
        openedAt: new Date().toISOString(),
        caseName: selectedCase.name
      };
      user.inventory.push(inventoryEntry);
      user.opened += 1;
      saveDb();
      return res.json({ ...publicState(user), reward });
    }

    if (action === "daily") {
      const today = new Date().toISOString().slice(0, 10);
      if (user.lastDaily === today) {
        return res.status(409).json({ ...publicState(user), error: "Щоденний бонус уже отримано сьогодні." });
      }
      user.balance += 2;
      user.lastDaily = today;
      saveDb();
      return res.json({ ...publicState(user), message: "Отримано +2 віртуальні бали!" });
    }

    if (action === "task") {
      if (user.taskClaimed) {
        return res.status(409).json({ ...publicState(user), error: "Це завдання вже виконано." });
      }
      if (user.opened < 3) {
        return res.status(400).json({ ...publicState(user), error: "Відкрий 3 безкоштовні кейси, щоб виконати завдання." });
      }
      user.balance += 5;
      user.taskClaimed = true;
      saveDb();
      return res.json({ ...publicState(user), message: "Завдання виконано: +5 віртуальних балів!" });
    }

    if (action === "remove") {
      const index = user.inventory.findIndex(entry => entry.uid === itemId);
      if (index < 0) return res.status(404).json({ ...publicState(user), error: "Предмет не знайдено." });
      user.inventory.splice(index, 1);
      saveDb();
      return res.json({ ...publicState(user), message: "Предмет прибрано з колекції." });
    }

    if (action === "clearInventory") {
      user.inventory = [];
      saveDb();
      return res.json({ ...publicState(user), message: "Колекцію очищено." });
    }

    return res.status(400).json({ ok: false, error: "Невідома дія." });
  } catch (error) {
    console.error("API error:", error);
    return res.status(500).json({ ok: false, error: "Внутрішня помилка сервера." });
  }
});

const html = `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#120b14">
<title>VINOR CASES</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
:root{--bg:#120b14;--card:#2a1630;--card2:#351d3b;--ink:#fff3e6;--mute:#c4a99f;--gold:#ff8a1f;--line:#56304f;--green:#9be85e}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at top,#32183b 0,#120b14 48%);color:var(--ink);font-family:Arial,sans-serif;min-height:100vh}
.wrap{max-width:720px;margin:auto;padding:16px 14px 34px}.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
.brand{font-weight:900;font-size:22px;letter-spacing:.5px}.balance{background:#211426;border:1px solid var(--line);border-radius:14px;padding:9px 12px;font-weight:800;color:#ffd18c;white-space:nowrap}
.profile{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:12px;padding:10px;font-size:18px}
.hero{background:linear-gradient(135deg,#45204b,#24152d);border:1px solid #69375f;border-radius:20px;padding:18px;margin-bottom:16px}
.hero h1{font-size:22px;margin:0 0 7px}.hero p{color:var(--mute);margin:0;line-height:1.4;font-size:14px}
.nav{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:15px 0}
.nav button{background:var(--card);border:1px solid var(--line);color:var(--ink);border-radius:13px;padding:12px 4px;font-weight:700;font-size:12px}
.nav button.active{background:#57305c;border-color:var(--gold);color:#ffd18c}
h2{font-size:19px;margin:18px 0 12px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
.case{background:linear-gradient(145deg,#35203b,#211426);border:1px solid var(--line);border-radius:17px;padding:17px;text-align:center}
.case .emoji{font-size:42px}.case h3{margin:7px 0 4px;font-size:16px}.case p{color:var(--mute);font-size:12px;min-height:28px;margin:0 0 12px}
button.primary{width:100%;background:linear-gradient(90deg,#ff8a1f,#ffc05c);border:0;border-radius:12px;padding:12px;color:#271323;font-weight:900;font-size:14px}
button.secondary{background:#3b2441;border:1px solid var(--line);color:var(--ink);border-radius:11px;padding:10px 12px;font-weight:700}
.panel{background:#211426;border:1px solid var(--line);border-radius:16px;padding:15px;margin:12px 0}
.muted{color:var(--mute);font-size:13px;line-height:1.5}.item{display:flex;align-items:center;gap:10px;background:#2b1a31;border:1px solid var(--line);border-radius:13px;padding:11px;margin-bottom:8px}
.item .emoji{font-size:28px}.item .info{flex:1}.item strong{display:block}.item small{color:var(--mute)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.row>*{flex:1}
.notice{padding:11px 13px;background:#211426;border:1px solid var(--line);border-radius:12px;color:#ffd18c;font-size:13px;margin:12px 0}
.hidden{display:none!important}.empty{text-align:center;padding:25px;color:var(--mute);background:#211426;border:1px dashed var(--line);border-radius:15px}
footer{text-align:center;color:#8f788e;font-size:11px;padding:25px 0 5px}
@media(max-width:390px){.brand{font-size:18px}.nav button{font-size:11px}.wrap{padding:12px 10px}}
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <div class="brand">🎃 VINOR CASES</div>
    <div class="balance">⭐ <span id="balance">5000</span></div>
    <button class="profile" onclick="showTab('profile')" aria-label="Профіль">👤</button>
  </header>
  <section class="hero">
    <h1>Твоя колекція подарунків</h1>
    <p>Відкривай безкоштовні колекційні кейси та збирай предмети. Зірки тут — лише віртуальні бали, без поповнення чи виведення.</p>
  </section>
  <nav class="nav">
    <button id="nav-cases" class="active" onclick="showTab('cases')">🎁<br>Кейси</button>
    <button id="nav-bonuses" onclick="showTab('bonuses')">🎉<br>Бонуси</button>
    <button id="nav-inventory" onclick="showTab('inventory')">🎒<br>Інвентар</button>
    <button id="nav-profile" onclick="showTab('profile')">👤<br>Профіль</button>
  </nav>

  <main id="tab-cases">
    <h2>🎁 Обери кейс</h2>
    <div class="grid" id="cases"></div>
    <div id="reward" class="panel hidden"></div>
  </main>

  <main id="tab-bonuses" class="hidden">
    <h2>🎉 Бонуси та завдання</h2>
    <div class="panel">
      <h3>Щоденний бонус</h3>
      <p class="muted">Отримуй +2 віртуальні бали раз на день.</p>
      <button class="primary" id="dailyBtn" onclick="act('daily')">Забрати +2 ⭐</button>
    </div>
    <div class="panel">
      <h3>Колекціонер</h3>
      <p class="muted">Відкрий 3 безкоштовні кейси та отримай +5 віртуальних балів.</p>
      <button class="primary" id="taskBtn" onclick="act('task')">Забрати +5 ⭐</button>
    </div>
  </main>

  <main id="tab-inventory" class="hidden">
    <div class="row"><h2 style="flex:2">🎒 Інвентар</h2><button class="secondary" onclick="clearInventory()">Очистити все</button></div>
    <div id="inventory"></div>
  </main>

  <main id="tab-profile" class="hidden">
    <h2>👤 Профіль</h2>
    <div class="panel">
      <p class="muted">Гравець</p><h3 id="playerName">Гравець</h3>
      <div class="row"><div><strong id="opened">0</strong><p class="muted">Відкрито кейсів</p></div><div><strong id="itemCount">0</strong><p class="muted">Предметів у колекції</p></div></div>
      <p class="muted">Баланс — це демонстраційні віртуальні бали. Вони не мають грошової вартості, не купуються та не виводяться.</p>
    </div>
  </main>
  <div id="status" class="notice hidden" role="status"></div>
  <footer>❤️ VINOR CASES — збирай свою колекцію</footer>
</div>
<script>
const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();
let S = { balance:5000, inventory:[], opened:0, taskClaimed:false, lastDaily:null, items:[], cases:[] };
let busy = false;

function showStatus(message) {
  const el = document.getElementById("status");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(showStatus.timer);
  showStatus.timer = setTimeout(() => el.classList.add("hidden"), 3200);
}
function showTab(name) {
  ["cases","bonuses","inventory","profile"].forEach(tab => {
    document.getElementById("tab-" + tab).classList.toggle("hidden", tab !== name);
    document.getElementById("nav-" + tab).classList.toggle("active", tab === name);
  });
  render();
}
async function api(action, extra = {}) {
  const response = await fetch("/api", {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({ action, initData: tg?.initData || "", ...extra })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.error || "Помилка запиту.");
  S = data;
  render();
  return data;
}
async function act(action, extra = {}) {
  if (busy) return;
  busy = true;
  try {
    const data = await api(action, extra);
    showStatus(data.message || "Готово!");
  } catch (error) {
    showStatus(error.message);
  } finally {
    busy = false;
  }
}
async function openCase(caseId) {
  if (busy) return;
  busy = true;
  const rewardBox = document.getElementById("reward");
  rewardBox.classList.add("hidden");
  try {
    const data = await api("open", { caseId });
    const reward = data.reward;
    rewardBox.innerHTML = '<div style="text-align:center"><div style="font-size:54px">' +
      escapeHtml(reward.icon) + '</div><h3>Предмет додано до колекції!</h3><p>' +
      escapeHtml(reward.name) + '</p></div>';
    rewardBox.classList.remove("hidden");
    showStatus("Кейс відкрито безкоштовно!");
  } catch (error) {
    showStatus(error.message);
  } finally {
    busy = false;
  }
}
async function removeItem(uid) {
  await act("remove", { itemId:uid });
}
async function clearInventory() {
  if (!S.inventory.length) return showStatus("Колекція вже порожня.");
  if (!confirm("Очистити всю колекцію?")) return;
  await act("clearInventory");
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function render() {
  document.getElementById("balance").textContent = S.balance ?? 5000;
  document.getElementById("playerName").textContent = S.name || "Гравець";
  document.getElementById("opened").textContent = S.opened || 0;
  document.getElementById("itemCount").textContent = S.inventory?.length || 0;

  const cases = document.getElementById("cases");
  cases.innerHTML = (S.cases || []).map(c => '<article class="case"><div class="emoji">' +
    escapeHtml(c.icon) + '</div><h3>' + escapeHtml(c.name) + '</h3><p>' +
    escapeHtml(c.description) + '</p><button class="primary" onclick="openCase(\\'' +
    escapeHtml(c.id) + '\\')">Відкрити безкоштовно</button></article>').join("");

  const inventory = document.getElementById("inventory");
  if (!S.inventory?.length) {
    inventory.innerHTML = '<div class="empty">Тут поки немає предметів.<br>Відкрий безкоштовний кейс!</div>';
  } else {
    inventory.innerHTML = S.inventory.map(entry => {
      const item = (S.items || []).find(i => i.id === entry.itemId);
      if (!item) return "";
      return '<div class="item"><div class="emoji">' + escapeHtml(item.icon) +
        '</div><div class="info"><strong>' + escapeHtml(item.name) +
        '</strong><small>' + escapeHtml(entry.caseName || "Кейс") +
        '</small></div><button class="secondary" onclick="removeItem(\\'' +
        escapeHtml(entry.uid) + '\\')">Прибрати</button></div>';
    }).join("");
  }

  const today = new Date().toISOString().slice(0,10);
  const dailyBtn = document.getElementById("dailyBtn");
  dailyBtn.disabled = S.lastDaily === today;
  dailyBtn.textContent = dailyBtn.disabled ? "Бонус уже отримано" : "Забрати +2 ⭐";
  dailyBtn.style.opacity = dailyBtn.disabled ? ".55" : "1";

  const taskBtn = document.getElementById("taskBtn");
  taskBtn.disabled = S.taskClaimed || S.opened < 3;
  taskBtn.textContent = S.taskClaimed ? "Завдання виконано" : S.opened < 3 ? "Відкрий ще " + (3-S.opened) + " кейс(и)" : "Забрати +5 ⭐";
  taskBtn.style.opacity = taskBtn.disabled ? ".55" : "1";
}
(async function init() {
  try {
    if (!tg?.initData) {
      document.body.innerHTML = '<div class="wrap"><div class="hero"><h1>Відкрий VINOR CASES у Telegram</h1><p>Для захищеного входу запусти цей Mini App через кнопку свого Telegram-бота.</p></div></div>';
      return;
    }
    const data = await api("state");
    render();
  } catch (error) {
    document.body.innerHTML = '<div class="wrap"><div class="hero"><h1>Не вдалося увійти</h1><p>' +
      escapeHtml(error.message) + '</p><p class="muted">Перевір BOT_TOKEN у змінних середовища Render і відкрий Mini App ще раз.</p></div></div>';
  }
})();
</script>
</body>
</html>`;

app.get("/", (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(html);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`VINOR CASES запущено на порті ${PORT}`);
});
