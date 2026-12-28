/* =========================================================
   TRADE WITH ABDULLAH BOT
   Complete app.js - Compatible with supplied index.html
   License + Screenshot + Manual Analysis + History + Stats
========================================================= */

"use strict";

/* ---------------- CONFIGURATION ---------------- */

const $ = id => document.getElementById(id);

const LICENSE_API =
  window.AWAIS_LICENSE_API ||
  "https://awais-quotex-license.awaisarshad241245.workers.dev";

const HISTORY_KEY = "aqb_final_history";
const LICENSE_KEY = "awq_license_key";
const SETTINGS_KEY = "aqb_settings";

const PAIRS = [
  "EUR/USD OTC", "GBP/USD OTC", "GBP/JPY OTC",
  "GBP/NZD OTC", "EUR/GBP OTC", "EUR/JPY OTC",
  "EUR/AUD OTC", "EUR/CAD OTC", "AUD/USD OTC",
  "AUD/JPY OTC", "AUD/CAD OTC", "AUD/NZD OTC",
  "NZD/USD OTC", "NZD/JPY OTC", "NZD/CAD OTC",
  "USD/JPY OTC", "USD/CHF OTC", "USD/CAD OTC",
  "CAD/JPY OTC", "CHF/JPY OTC", "GBP/JPY",
  "EUR/USD", "GBP/USD", "USD/JPY",
  "Gold", "Silver", "Bitcoin", "Ethereum"
];

let history = [];
let settings = {};
let currentImage = null;
let lastSignal = null;
let timerInterval = null;
let timerRemaining = 0;

/* ---------------- STORAGE ---------------- */

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (e) {
    return fallback;
  }
}

function saveHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function saveSettingsData() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

history = readStorage(HISTORY_KEY, []);
if (!Array.isArray(history)) history = [];

settings = readStorage(SETTINGS_KEY, {});
if (!settings || typeof settings !== "object") settings = {};

/* ---------------- HELPERS ---------------- */

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function setHTML(id, value) {
  const el = $(id);
  if (el) el.innerHTML = value;
}

function numberSetting(id, fallback) {
  const value = Number(settings[id]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function dateValue(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

/* ---------------- PAIRS ---------------- */

function setupPairs() {
  const select = $("pair");
  if (!select) return;

  select.innerHTML = "";

  PAIRS.forEach(pair => {
    const option = document.createElement("option");
    option.value = pair;
    option.textContent = pair;
    select.appendChild(option);
  });

  select.value = "EUR/USD OTC";

  $("pairSearch").addEventListener("input", () => {
    const query = $("pairSearch").value.toLowerCase().trim();

    const match = PAIRS.find(pair =>
      pair.toLowerCase().includes(query)
    );

    if (match) select.value = match;
  });
}

/* ---------------- TABS ---------------- */

function setupTabs() {
  document.querySelectorAll("[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-tab]").forEach(b =>
        b.classList.remove("active")
      );

      document.querySelectorAll(".panel").forEach(panel =>
        panel.classList.remove("active")
      );

      button.classList.add("active");

      const panel = $(button.dataset.tab);
      if (panel) panel.classList.add("active");

      if (button.dataset.tab === "stats") updateStats();
      if (button.dataset.tab === "history") renderHistory();
    });
  });
}

/* ---------------- INDICATORS ---------------- */

function calculateEMA(values, period) {
  if (!values.length) return 0;

  const multiplier = 2 / (period + 1);
  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * multiplier +
      result * (1 - multiplier);
  }

  return result;
}

function calculateRSI(values, period) {
  if (values.length <= period) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i] - values[i - 1];

    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  if (losses === 0) return 100;

  const rs = (gains / period) / (losses / period);
  return 100 - (100 / (1 + rs));
}

function calculateMACD(values) {
  const fast = calculateEMA(values, numberSetting("macdFast", 12));
  const slow = calculateEMA(values, numberSetting("macdSlow", 26));
  const macd = fast - slow;

  const differences = [];

  for (let i = 1; i < values.length; i++) {
    differences.push(
      calculateEMA(values.slice(0, i + 1), numberSetting("macdFast", 12)) -
      calculateEMA(values.slice(0, i + 1), numberSetting("macdSlow", 26))
    );
  }

  const signal = differences.length
    ? calculateEMA(differences, numberSetting("macdSignal", 9))
    : 0;

  return { macd, signal };
}

function calculateIndicators(values) {
  const rsi = calculateRSI(
    values,
    numberSetting("rsiPeriod", 14)
  );

  const ema1 = calculateEMA(values, numberSetting("ema1", 9));
  const ema2 = calculateEMA(values, numberSetting("ema2", 20));
  const ema3 = calculateEMA(values, numberSetting("ema3", 50));
  const ema4 = calculateEMA(values, numberSetting("ema4", 200));

  const macd = calculateMACD(values);

  const recent = values.slice(-20);
  const support = Math.min(...recent);
  const resistance = Math.max(...recent);

  let score = 0;

  if (ema1 > ema2) score++;
  else if (ema1 < ema2) score--;

  if (ema3 > ema4) score++;
  else if (ema3 < ema4) score--;

  if (macd.macd > macd.signal) score++;
  else if (macd.macd < macd.signal) score--;

  if (values[values.length - 1] > values[values.length - 2]) score += 0.5;
  else score -= 0.5;

  if (rsi > 50 && rsi < 70) score += 0.5;
  if (rsi < 50 && rsi > 30) score -= 0.5;

  return {
    rsi,
    ema1,
    ema2,
    ema3,
    ema4,
    macd,
    support,
    resistance,
    score
  };
}

/* ---------------- SIGNAL ANALYSIS ---------------- */

function analyzePrices(values, source) {
  if (!Array.isArray(values) || values.length < 15) {
    alert("Analysis ke liye kam az kam 15 candle values chahiye.");
    return;
  }

  if (values.some(v => !Number.isFinite(v))) {
    alert("Price values valid nahi hain.");
    return;
  }

  const data = calculateIndicators(values);

  let signal = "WAIT";
  let direction = "wait";

  if (data.score >= 2) {
    signal = "CALL";
    direction = "call";
  } else if (data.score <= -2) {
    signal = "PUT";
    direction = "put";
  }

  const confidence = Math.min(
    88,
    Math.max(50, Math.round(50 + Math.abs(data.score) * 9))
  );

  let trend = "Sideways / Weak";

  if (data.ema1 > data.ema2 && data.ema3 > data.ema4) {
    trend = "Bullish";
  } else if (data.ema1 < data.ema2 && data.ema3 < data.ema4) {
    trend = "Bearish";
  }

  const pair = $("pair").value;
  const expiry = Number($("expiry").value);

  let explanation = "";

  if (signal === "CALL") {
    explanation =
      "Indicators mein bullish pressure nazar aa raha hai. EMA aur MACD ki direction positive hai. CALL sirf tab consider karo jab chart par confirmation bhi mile.";
  } else if (signal === "PUT") {
    explanation =
      "Indicators mein bearish pressure nazar aa raha hai. EMA aur MACD ki direction negative hai. PUT sirf tab consider karo jab chart par confirmation bhi mile.";
  } else {
    explanation =
      "Indicators ek doosre ko clear confirmation nahi de rahe. Is waqt WAIT behtar hai. Strong direction ka intezar karo.";
  }

  if (data.rsi >= 70) {
    explanation += " RSI overbought zone mein hai.";
  } else if (data.rsi <= 30) {
    explanation += " RSI oversold zone mein hai.";
  }

  setText("signal", signal);
  $("signal").className = "signal " + direction;

  setText("confidence", "Analysis score: " + confidence + "%");
  $("confidenceBar").style.width = confidence + "%";

  setText(
    "summary",
    pair + " | " + source + " | " +
    values.length + " candles analyzed"
  );

  setText("rsi", data.rsi.toFixed(2));
  setText(
    "macd",
    data.macd.macd.toFixed(5) + " / " +
    data.macd.signal.toFixed(5)
  );

  setText(
    "emaShort",
    data.ema1.toFixed(5) + " / " + data.ema2.toFixed(5)
  );

  setText(
    "emaLong",
    data.ema3.toFixed(5) + " / " + data.ema4.toFixed(5)
  );

  setText("trend", trend);

  setText(
    "levels",
    data.support.toFixed(5) + " / " +
    data.resistance.toFixed(5)
  );

  setText(
    "pattern",
    "Score: " + data.score.toFixed(1) +
    " | Source: " + source
  );

  setText("explanation", explanation);

  lastSignal = {
    id: Date.now(),
    pair,
    signal,
    confidence,
    rsi: data.rsi,
    macd: data.macd.macd,
    emaShort: data.ema1,
    emaLong: data.ema3,
    trend,
    levels: data.support.toFixed(5) + " / " +
      data.resistance.toFixed(5),
    explanation,
    expiry,
    result: "",
    date: new Date().toISOString()
  };

  history.unshift(lastSignal);
  history = history.slice(0, 1000);

  saveHistory();
  renderHistory();
  updateStats();

  $("winBtn").disabled = false;
  $("lossBtn").disabled = false;

  startCountdown(expiry);
}

/* ---------------- MANUAL PRICES ---------------- */

function setupManualAnalysis() {
  $("manualBtn").addEventListener("click", () => {
    const raw = $("closes").value.trim();

    const values = raw
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(Number);

    if (values.length < 15 || values.some(v => !Number.isFinite(v))) {
      alert("Kam az kam 15 valid close prices comma se enter karein.");
      return;
    }

    analyzePrices(values, "Manual prices");
  });
}

/* ---------------- SCREENSHOT ---------------- */

function setupImageUpload() {
  $("image").addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please valid image select karein.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      currentImage = reader.result;

      $("preview").src = currentImage;
      $("preview").style.display = "block";
      $("analyzeBtn").disabled = false;

      const filename = file.name.toLowerCase();

      const match = PAIRS.find(pair =>
        filename.includes(pair.toLowerCase().replace(/\s/g, ""))
      );

      if (match) $("pair").value = match;
    };

    reader.readAsDataURL(file);
  });

  $("clearImage").addEventListener("click", () => {
    currentImage = null;
    $("image").value = "";
    $("preview").src = "";
    $("preview").style.display = "none";
    $("analyzeBtn").disabled = true;
  });

  $("analyzeBtn").addEventListener("click", analyzeScreenshot);
}

function analyzeScreenshot() {
  if (!currentImage) {
    alert("Pehle screenshot upload karein.");
    return;
  }

  const image = new Image();

  image.onload = () => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    const width = Math.min(image.width, 1000);
    const scale = width / image.width;
    const height = Math.round(image.height * scale);

    canvas.width = width;
    canvas.height = height;

    ctx.drawImage(image, 0, 0, width, height);

    const pixels = ctx.getImageData(0, 0, width, height).data;

    const buckets = 60;
    const sums = Array(buckets).fill(0);
    const counts = Array(buckets).fill(0);

    for (let x = 0; x < width; x++) {
      const bucket = Math.min(
        buckets - 1,
        Math.floor(x / width * buckets)
      );

      for (let y = 0; y < height; y++) {
        const index = (y * width + x) * 4;

        const r = pixels[index];
        const g = pixels[index + 1];
        const b = pixels[index + 2];

        const green = g > r * 1.25 && g > b * 1.1 && g > 90;
        const red = r > g * 1.35 && r > b * 1.15 && r > 100;

        if (green || red) {
          sums[bucket] += y;
          counts[bucket]++;
        }
      }
    }

    const values = [];

    for (let i = 0; i < buckets; i++) {
      if (counts[i] > 0) {
        const averageY = sums[i] / counts[i];
        values.push(height - averageY);
      }
    }

    if (values.length < 15) {
      alert(
        "Screenshot se candles clear detect nahi huay. " +
        "Chart ko crop karein ya manual close prices use karein."
      );
      return;
    }

    analyzePrices(values, "Screenshot pixels (approximate)");
  };

  image.onerror = () => {
    alert("Screenshot read nahi ho saka. Dobara upload karein.");
  };

  image.src = currentImage;
}

/* ---------------- COUNTDOWN ---------------- */

function startCountdown(seconds) {
  clearInterval(timerInterval);

  timerRemaining = seconds;

  function tick() {
    if (timerRemaining <= 0) {
      setText("countdown", "Expiry time complete");
      clearInterval(timerInterval);
      return;
    }

    const minutes = Math.floor(timerRemaining / 60);
    const secondsLeft = timerRemaining % 60;

    setText(
      "countdown",
      "Expiry: " +
      String(minutes).padStart(2, "0") + ":" +
      String(secondsLeft).padStart(2, "0")
    );

    timerRemaining--;
  }

  tick();
  timerInterval = setInterval(tick, 1000);
}

/* ---------------- WIN / LOSS ---------------- */

function recordResult(result) {
  if (!lastSignal) {
    alert("Pehle analysis karein.");
    return;
  }

  const item = history.find(x => x.id === lastSignal.id);

  if (!item) return;

  if (item.result) {
    alert("Is signal ka result pehle record ho chuka hai.");
    return;
  }

  item.result = result;
  item.resultDate = new Date().toISOString();

  saveHistory();
  renderHistory();
  updateStats();

  $("winBtn").disabled = true;
  $("lossBtn").disabled = true;

  alert(result + " successfully recorded.");
}

function setupResultButtons() {
  $("winBtn").addEventListener("click", () => recordResult("WIN"));
  $("lossBtn").addEventListener("click", () => recordResult("LOSS"));
}

/* ---------------- HISTORY ---------------- */

function renderHistory() {
  const container = $("historyTable");

  if (!history.length) {
    container.textContent = "No records yet.";
    return;
  }

  let html = `
    <table class="history">
      <thead>
        <tr>
          <th>Date</th>
          <th>Pair</th>
          <th>Signal</th>
          <th>Score</th>
          <th>Result</th>
        </tr>
      </thead>
      <tbody>
  `;

  history.slice(0, 100).forEach(item => {
    html += `
      <tr>
        <td>${escapeHTML(dateValue(item.date).toLocaleString())}</td>
        <td>${escapeHTML(item.pair)}</td>
        <td>${escapeHTML(item.signal)}</td>
        <td>${escapeHTML(item.confidence)}%</td>
        <td>${escapeHTML(item.result || "Pending")}</td>
      </tr>
    `;
  });

  html += "</tbody></table>";
  container.innerHTML = html;
}

/* ---------------- STATISTICS ---------------- */

function updateStats() {
  const completed = history.filter(x =>
    x.result === "WIN" || x.result === "LOSS"
  );

  const wins = completed.filter(x => x.result === "WIN").length;
  const losses = completed.filter(x => x.result === "LOSS").length;

  const rate = completed.length
    ? Math.round(wins / completed.length * 100)
    : 0;

  setText("allTrades", completed.length);
  setText("allWins", wins);
  setText("allLoss", losses);
  setText("allRate", rate + "%");

  let winStreak = 0;
  let lossStreak = 0;

  for (const item of completed) {
    if (item.result === "WIN" && lossStreak === 0) winStreak++;
    else if (item.result === "LOSS" && winStreak === 0) lossStreak++;
    else break;
  }

  setText("winStreak", winStreak);
  setText("lossStreak", lossStreak);

  const now = new Date();

  const today = completed.filter(x => {
    const d = dateValue(x.resultDate || x.date);
    return d.toDateString() === now.toDateString();
  });

  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);

  const week = completed.filter(x =>
    dateValue(x.resultDate || x.date) >= weekStart
  );

  const month = completed.filter(x => {
    const d = dateValue(x.resultDate || x.date);
    return d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth();
  });

  function groupRate(items) {
    if (!items.length) return "0%";
    const count = items.filter(x => x.result === "WIN").length;
    return Math.round(count / items.length * 100) + "%";
  }

  setText("dayN", today.length);
  setText("weekN", week.length);
  setText("monthN", month.length);

  setText("dayRate", groupRate(today));
  setText("weekRate", groupRate(week));
  setText("monthRate", groupRate(month));
}

/* ---------------- EXPORT CSV ---------------- */

function exportCSV() {
  if (!history.length) {
    alert("Export karne ke liye history nahi hai.");
    return;
  }

  const rows = [
    ["Date", "Pair", "Signal", "Confidence", "RSI", "MACD", "Trend", "Result"]
  ];

  history.forEach(item => {
    rows.push([
      item.date,
      item.pair,
      item.signal,
      item.confidence,
      item.rsi,
      item.macd,
      item.trend,
      item.result
    ]);
  });

  const csv = rows.map(row =>
    row.map(value =>
      '"' + String(value ?? "").replace(/"/g, '""') + '"'
    ).join(",")
  ).join("\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "abdullah-bot-history.csv";
  link.click();

  URL.revokeObjectURL(url);
}

/* ---------------- HISTORY BUTTONS ---------------- */

function setupHistoryButtons() {
  $("deleteHistory").addEventListener("click", () => {
    if (!confirm("Kya aap poori history delete karna chahte hain?")) {
      return;
    }

    history = [];
    lastSignal = null;

    saveHistory();
    renderHistory();
    updateStats();

    $("winBtn").disabled = true;
    $("lossBtn").disabled = true;
  });

  $("exportBtn").addEventListener("click", exportCSV);
}

/* ---------------- SETTINGS ---------------- */

function setupSettings() {
  const ids = [
    "rsiPeriod", "macdFast", "macdSlow",
    "macdSignal", "ema1", "ema2", "ema3", "ema4"
  ];

  ids.forEach(id => {
    if (settings[id] && $(id)) {
      $(id).value = settings[id];
    }
  });

  $("saveSettings").addEventListener("click", () => {
    ids.forEach(id => {
      settings[id] = Number($(id).value);
    });

    saveSettingsData();
    alert("Settings successfully saved.");
  });
}

/* ---------------- LICENSE SYSTEM ---------------- */

async function verifyLicense(key, activate = false) {
  const message = $("licenseMsg");
  const button = $("activateLicense");

  key = String(key || "").trim().toUpperCase();

  if (!key) {
    if (message) message.textContent = "License key enter karein.";
    return false;
  }

  if (message) {
    message.textContent = "License server se connection ho raha hai...";
  }

  if (button) button.disabled = true;

  try {
    const endpoint =
      LICENSE_API.replace(/\/$/, "") +
      (activate ? "/activate" : "/validate");

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ key })
    });

    let data;

    try {
      data = await response.json();
    } catch (e) {
      throw new Error("License server ka response samajh nahi aaya.");
    }

    if (!response.ok || !data || data.ok !== true) {
      throw new Error(
        data && data.message
          ? data.message
          : "License verification failed."
      );
    }

    localStorage.setItem(LICENSE_KEY, key);

    $("licenseGate").style.display = "none";
    document.body.classList.remove("locked");

    setText("licenseStatus", "Lifetime license verified successfully.");

    if (message) message.textContent = "License verified.";

    return true;

  } catch (error) {
    if (message) {
      message.textContent =
        error.message || "License server se connection nahi ho saka.";
    }

    return false;

  } finally {
    if (button) button.disabled = false;
  }
}

function setupLicense() {
  $("activateLicense").addEventListener("click", () => {
    const key = $("licenseKey").value.trim();
    verifyLicense(key, true);
  });

  $("licenseKey").addEventListener("keydown", event => {
    if (event.key === "Enter") {
      verifyLicense($("licenseKey").value, true);
    }
  });

  $("checkLicense").addEventListener("click", async () => {
    const key = localStorage.getItem(LICENSE_KEY);

    if (!key) {
      setText("licenseStatus", "No saved license key.");
      return;
    }

    const valid = await verifyLicense(key, false);

    if (!valid) {
      setText("licenseStatus", "License verification failed.");
    }
  });

  const savedKey = localStorage.getItem(LICENSE_KEY);

  if (savedKey) {
    $("licenseKey").value = savedKey;
    verifyLicense(savedKey, false);
  }
}

/* ---------------- START APP ---------------- */

function startApp() {
  setupPairs();
  setupTabs();
  setupManualAnalysis();
  setupImageUpload();
  setupResultButtons();
  setupHistoryButtons();
  setupSettings();
  setupLicense();

  renderHistory();
  updateStats();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startApp);
} else {
  startApp();
}
