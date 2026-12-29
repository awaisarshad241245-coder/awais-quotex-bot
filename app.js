
/* =========================================================
   TRADE WITH ABDULLAH BOT
   Improved analysis + 3-2-1 countdown + NEW SIGNAL blink
   Existing license, history, settings and pairs preserved
========================================================= */

"use strict";

const $ = id => document.getElementById(id);

const LICENSE_API =
  window.AWAIS_LICENSE_API ||
  "https://awais-quotex-license.awaisarshad241245.workers.dev";

const HISTORY_KEY = "aqb_final_history";
const LICENSE_KEY = "awq_license_key";
const SETTINGS_KEY = "aqb_settings";

/* PAIRS */

const PAIRS = [
  "USD/ZAR OTC", "NZD/USD OTC", "EUR/NZD OTC",
  "NZD/JPY OTC", "EUR/GBP OTC", "NZD/CAD OTC",
  "USD/COP OTC", "USD/IDR OTC", "USD/MXN OTC",
  "USD/PHP OTC", "GBP/NZD OTC", "USD/ARS OTC",
  "USD/DZD OTC", "USD/BRL OTC", "NZD/CHF OTC",
  "USD/BDT OTC", "USD/EGP OTC", "USD/NGN OTC",
  "USD/PKR OTC", "USD/INR OTC", "AUD/NZD OTC",
  "CAD/CHF OTC",
  "EUR/JPY", "EUR/USD", "GBP/JPY", "AUD/JPY",
  "CAD/JPY", "CHF/JPY", "EUR/AUD", "AUD/CAD",
  "AUD/CHF", "EUR/CAD", "EUR/CHF", "GBP/USD",
  "USD/CAD", "AUD/USD", "GBP/AUD", "GBP/CAD",
  "GBP/CHF", "USD/CHF", "USD/JPY"
];

let history = [];
let settings = {};
let currentImage = null;
let lastSignal = null;
let timerInterval = null;
let timerRemaining = 0;
let analysisBusy = false;

/* STORAGE */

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

/* HELPERS */

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function numberSetting(id, fallback) {
  const n = Number(settings[id]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function dateValue(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

/* PAIRS */

function setupPairs() {
  const select = $("pair");
  if (!select) return;

  const oldPair = select.value;
  select.innerHTML = "";

  PAIRS.forEach(pair => {
    const option = document.createElement("option");
    option.value = pair;
    option.textContent = pair;
    select.appendChild(option);
  });

  select.value = PAIRS.includes(oldPair)
    ? oldPair
    : "EUR/USD";

  const search = $("pairSearch");

  if (search) {
    search.addEventListener("input", () => {
      const q = search.value.toLowerCase().trim();
      const match = PAIRS.find(p => p.toLowerCase().includes(q));
      if (match) select.value = match;
    });
  }
}

/* TABS */

function setupTabs() {
  document.querySelectorAll("[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-tab]").forEach(b =>
        b.classList.remove("active")
      );

      document.querySelectorAll(".panel").forEach(p =>
        p.classList.remove("active")
      );

      button.classList.add("active");

      const panel = $(button.dataset.tab);
      if (panel) panel.classList.add("active");

      if (button.dataset.tab === "stats") updateStats();
      if (button.dataset.tab === "history") renderHistory();
    });
  });
}

/* INDICATORS */

function calculateEMA(values, period) {
  if (!values.length) return 0;

  const k = 2 / (period + 1);
  let ema = values[0];

  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }

  return ema;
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

  if (losses === 0) return gains === 0 ? 50 : 100;
  if (gains === 0) return 0;

  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function calculateMACD(values) {
  const fast = numberSetting("macdFast", 12);
  const slow = numberSetting("macdSlow", 26);
  const signalPeriod = numberSetting("macdSignal", 9);

  const differences = [];

  for (let i = 0; i < values.length; i++) {
    const part = values.slice(0, i + 1);
    differences.push(
      calculateEMA(part, fast) - calculateEMA(part, slow)
    );
  }

  const macd = differences[differences.length - 1] || 0;
  const signal = calculateEMA(differences, signalPeriod);

  return { macd, signal };
}

function calculateIndicators(values) {
  const rsi = calculateRSI(values, numberSetting("rsiPeriod", 14));

  const ema1 = calculateEMA(values, numberSetting("ema1", 9));
  const ema2 = calculateEMA(values, numberSetting("ema2", 20));
  const ema3 = calculateEMA(values, numberSetting("ema3", 50));
  const ema4 = calculateEMA(values, numberSetting("ema4", 200));

  const macd = calculateMACD(values);

  const recent = values.slice(-20);
  const support = Math.min(...recent);
  const resistance = Math.max(...recent);

  const last = values[values.length - 1];
  const previous = values[values.length - 2];

  const shortAverage =
    values.slice(-5).reduce((a, b) => a + b, 0) / 5;

  const previousAverage =
    values.slice(-10, -5).reduce((a, b) => a + b, 0) / 5;

  return {
    rsi, ema1, ema2, ema3, ema4, macd,
    support, resistance, last, previous,
    shortAverage, previousAverage
  };
}

/* SCORING ENGINE */

function analyzePrices(values, source) {
  if (!Array.isArray(values) || values.length < 15) {
    alert("Analysis ke liye kam az kam 15 price values chahiye.");
    return;
  }

  if (values.some(v => !Number.isFinite(v))) {
    alert("Price values valid nahi hain.");
    return;
  }

  const d = calculateIndicators(values);

  // Each indicator contributes to directional evidence.
  let bullish = 0;
  let bearish = 0;

  if (d.ema1 > d.ema2) bullish += 2;
  else bearish += 2;

  if (d.ema3 > d.ema4) bullish += 1.5;
  else bearish += 1.5;

  if (d.macd.macd > d.macd.signal) bullish += 2;
  else bearish += 2;

  if (d.rsi > 52 && d.rsi < 68) bullish += 1.5;
  else if (d.rsi < 48 && d.rsi > 32) bearish += 1.5;
  else if (d.rsi >= 68) bearish += 0.5;
  else if (d.rsi <= 32) bullish += 0.5;

  if (d.last > d.previous) bullish += 1;
  else if (d.last < d.previous) bearish += 1;

  if (d.shortAverage > d.previousAverage) bullish += 1;
  else if (d.shortAverage < d.previousAverage) bearish += 1;

  const difference = bullish - bearish;
  const direction = difference >= 0 ? "call" : "put";
  const signal = direction === "call" ? "BUY" : "SELL";

  const total = bullish + bearish || 1;
  const agreement = Math.abs(difference) / total;

  // Heuristic technical score, NOT a win probability.
  const confidence = Math.round(
    Math.min(85, 50 + agreement * 35)
  );

  let trend = "Sideways / Weak";

  if (d.ema1 > d.ema2 && d.ema3 > d.ema4) {
    trend = "Bullish";
  } else if (d.ema1 < d.ema2 && d.ema3 < d.ema4) {
    trend = "Bearish";
  }

  const pair = $("pair")?.value || "Unknown pair";
  const expiry = Number($("expiry")?.value || 60);

  let explanation =
    signal + " selected from indicator comparison. " +
    "Bullish score: " + bullish.toFixed(1) +
    ", bearish score: " + bearish.toFixed(1) + ".";

  if (d.rsi >= 70) {
    explanation += " RSI overbought: reversal risk.";
  } else if (d.rsi <= 30) {
    explanation += " RSI oversold: reversal risk.";
  }

  if (agreement < 0.2) {
    explanation += " Indicators are conflicting; technical confidence is weak.";
  } else if (agreement > 0.65) {
    explanation += " Indicators show stronger directional agreement.";
  }

  setText("signal", signal);

  const signalEl = $("signal");
  if (signalEl) {
    signalEl.className = "signal " + direction + " new-signal-blink";
  }

  setText("confidence", "Technical score: " + confidence + "%");

  const bar = $("confidenceBar");
  if (bar) bar.style.width = confidence + "%";

  setText(
    "summary",
    pair + " | " + source + " | " +
    values.length + " values analyzed"
  );

  setText("rsi", d.rsi.toFixed(2));
  setText(
    "macd",
    d.macd.macd.toFixed(5) + " / " + d.macd.signal.toFixed(5)
  );

  setText(
    "emaShort",
    d.ema1.toFixed(5) + " / " + d.ema2.toFixed(5)
  );

  setText(
    "emaLong",
    d.ema3.toFixed(5) + " / " + d.ema4.toFixed(5)
  );

  setText("trend", trend);

  setText(
    "levels",
    d.support.toFixed(5) + " / " + d.resistance.toFixed(5)
  );

  setText(
    "pattern",
    "Bullish: " + bullish.toFixed(1) +
    " | Bearish: " + bearish.toFixed(1)
  );

  setText("explanation", explanation);

  lastSignal = {
    id: Date.now(),
    pair,
    signal,
    confidence,
    rsi: d.rsi,
    macd: d.macd.macd,
    emaShort: d.ema1,
    emaLong: d.ema3,
    trend,
    levels: d.support.toFixed(5) + " / " +
      d.resistance.toFixed(5),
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

  if ($("winBtn")) $("winBtn").disabled = false;
  if ($("lossBtn")) $("lossBtn").disabled = false;

  startCountdown(expiry);

  // Stop blinking after 5 seconds.
  setTimeout(() => {
    if (signalEl) signalEl.classList.remove("new-signal-blink");
  }, 5000);
}

/* COUNTDOWN BEFORE ANALYSIS */

function runCountdown(callback) {
  if (analysisBusy) return;

  analysisBusy = true;

  const button = $("analyzeBtn");
  const manualButton = $("manualBtn");

  if (button) button.disabled = true;
  if (manualButton) manualButton.disabled = true;

  const signalEl = $("signal");
  let count = 3;

  function tick() {
    if (count > 0) {
      setText("signal", String(count));
      if (signalEl) {
        signalEl.className = "signal countdown-number";
      }

      count--;
      setTimeout(tick, 1000);
      return;
    }

    setText("signal", "ANALYZING...");

    setTimeout(() => {
      try {
        callback();
      } finally {
        setTimeout(() => {
          analysisBusy = false;
          if (button && currentImage) button.disabled = false;
          if (manualButton) manualButton.disabled = false;
        }, 300);
      }
    }, 400);
  }

  tick();
}

/* MANUAL ANALYSIS */

function setupManualAnalysis() {
  const button = $("manualBtn");
  if (!button) return;

  button.addEventListener("click", () => {
    const raw = $("closes")?.value.trim() || "";

    const values = raw
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(Number);

    if (values.length < 15 || values.some(v => !Number.isFinite(v))) {
      alert("Kam az kam 15 valid close prices enter karein.");
      return;
    }

    runCountdown(() => analyzePrices(values, "Manual prices"));
  });
}

/* SCREENSHOT UPLOAD */

function setupImageUpload() {
  const upload = $("image");
  if (!upload) return;

  upload.addEventListener("change", event => {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Valid image select karein.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      currentImage = reader.result;

      $("preview").src = currentImage;
      $("preview").style.display = "block";
      $("analyzeBtn").disabled = false;
    };

    reader.readAsDataURL(file);
  });

  $("clearImage")?.addEventListener("click", () => {
    currentImage = null;
    $("image").value = "";
    $("preview").src = "";
    $("preview").style.display = "none";
    $("analyzeBtn").disabled = true;
  });

  $("analyzeBtn")?.addEventListener("click", () => {
    if (!currentImage) {
      alert("Pehle screenshot upload karein.");
      return;
    }

    runCountdown(analyzeScreenshot);
  });
}

/* SCREENSHOT PIXEL ANALYSIS
   Approximate visual proxy only; not true OHLC candles.
*/

function analyzeScreenshot() {
  if (!currentImage) return;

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
        values.push(height - sums[i] / counts[i]);
      }
    }

    if (values.length < 15) {
      alert(
        "Screenshot se enough chart data detect nahi hua. " +
        "Chart ko crop karke dobara try karein ya manual prices use karein."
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

/* EXPIRY TIMER */

function startCountdown(seconds) {
  clearInterval(timerInterval);
  timerRemaining = seconds;

  function tick() {
    if (timerRemaining <= 0) {
      setText("countdown", "Expiry time complete");
      clearInterval(timerInterval);
      return;
    }

    const m = Math.floor(timerRemaining / 60);
    const s = timerRemaining % 60;

    setText(
      "countdown",
      "Expiry: " + String(m).padStart(2, "0") +
      ":" + String(s).padStart(2, "0")
    );

    timerRemaining--;
  }

  tick();
  timerInterval = setInterval(tick, 1000);
}

/* WIN / LOSS */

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
  $("winBtn")?.addEventListener("click", () => recordResult("WIN"));
  $("lossBtn")?.addEventListener("click", () => recordResult("LOSS"));
}

/* HISTORY */

function renderHistory() {
  const container = $("historyTable");
  if (!container) return;

  if (!history.length) {
    container.textContent = "No records yet.";
    return;
  }

  let html = `
    <table class="history">
      <thead>
        <tr>
          <th>Date</th><th>Pair</th><th>Signal</th>
          <th>Score</th><th>Result</th>
        </tr>
      </thead><tbody>`;

  history.slice(0, 100).forEach(item => {
    html += `
      <tr>
        <td>${escapeHTML(dateValue(item.date).toLocaleString())}</td>
        <td>${escapeHTML(item.pair)}</td>
        <td>${escapeHTML(item.signal)}</td>
        <td>${escapeHTML(item.confidence)}%</td>
        <td>${escapeHTML(item.result || "Pending")}</td>
      </tr>`;
  });

  container.innerHTML = html + "</tbody></table>";
}

/* STATS */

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

  const today = completed.filter(x =>
    dateValue(x.resultDate || x.date).toDateString() === now.toDateString()
  );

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
    return Math.round(
      items.filter(x => x.result === "WIN").length / items.length * 100
    ) + "%";
  }

  setText("dayN", today.length);
  setText("weekN", week.length);
  setText("monthN", month.length);
  setText("dayRate", groupRate(today));
  setText("weekRate", groupRate(week));
  setText("monthRate", groupRate(month));
}

/* EXPORT */

function exportCSV() {
  if (!history.length) {
    alert("Export karne ke liye history nahi hai.");
    return;
  }

  const rows = [
    ["Date", "Pair", "Signal", "Confidence", "RSI", "MACD", "Trend", "Result"]
  ];

  history.forEach(item => rows.push([
    item.date, item.pair, item.signal, item.confidence,
    item.rsi, item.macd, item.trend, item.result
  ]));

  const csv = rows.map(row =>
    row.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")
  ).join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "abdullah-bot-history.csv";
  link.click();

  URL.revokeObjectURL(url);
}

/* HISTORY BUTTONS */

function setupHistoryButtons() {
  $("deleteHistory")?.addEventListener("click", () => {
    if (!confirm("Kya aap poori history delete karna chahte hain?")) return;

    history = [];
    lastSignal = null;

    saveHistory();
    renderHistory();
    updateStats();

    $("winBtn").disabled = true;
    $("lossBtn").disabled = true;
  });

  $("exportBtn")?.addEventListener("click", exportCSV);
}

/* SETTINGS */

function setupSettings() {
  const ids = [
    "rsiPeriod", "macdFast", "macdSlow", "macdSignal",
    "ema1", "ema2", "ema3", "ema4"
  ];

  ids.forEach(id => {
    if (settings[id] && $(id)) $(id).value = settings[id];
  });

  $("saveSettings")?.addEventListener("click", () => {
    ids.forEach(id => {
      if ($(id)) settings[id] = Number($(id).value);
    });

    saveSettingsData();
    alert("Settings successfully saved.");
  });
}

/* SIGNAL ANIMATION STYLE */

function setupSignalStyle() {
  if ($("abdullahSignalStyle")) return;

  const style = document.createElement("style");
  style.id = "abdullahSignalStyle";

  style.textContent = `
    .new-signal-blink {
      animation: abdullahBlink .65s ease-in-out 7;
      font-weight: 900 !important;
    }

    .countdown-number {
      font-size: 2em !important;
      font-weight: 900 !important;
    }

    @keyframes abdullahBlink {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: .25; transform: scale(1.08); }
    }
  `;

  document.head.appendChild(style);
}

/* LICENSE SYSTEM */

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
      headers: { "Content-Type": "application/json" },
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

    if ($("licenseGate")) $("licenseGate").style.display = "none";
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
  $("activateLicense")?.addEventListener("click", () => {
    verifyLicense($("licenseKey").value, true);
  });
   
  $("licenseKey")?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      verifyLicense($("licenseKey").value, true);
    }
  });

  $("checkLicense")?.addEventListener("click", async () => {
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

/* START APP */

function startApp() {
  setupSignalStyle();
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
