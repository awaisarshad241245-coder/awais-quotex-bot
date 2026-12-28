
/* =========================================================
   TRADE WITH ABDULLAH BOT
   Corrected app.js - Compatible with current index.html
   Screenshot + Manual Analysis + History + Statistics
   Lifetime License + Local Settings
========================================================= */

"use strict";

/* ---------- CONFIGURATION ---------- */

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
let currentImage = null;
let lastSignal = null;
let timerInterval = null;
let timerRemaining = 0;
let settings = {};

/* ---------- STORAGE ---------- */

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

history = readStorage(HISTORY_KEY, []);
if (!Array.isArray(history)) history = [];

settings = readStorage(SETTINGS_KEY, {});

function saveHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/* ---------- PAIRS ---------- */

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

  $("pairSearch")?.addEventListener("input", event => {
    const query = event.target.value.toLowerCase();

    const match = PAIRS.find(p =>
      p.toLowerCase().includes(query)
    );

    if (match) select.value = match;
  });
}

/* ---------- TABS ---------- */

function setupTabs() {
  document.querySelectorAll("[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
      const name = button.dataset.tab;

      document.querySelectorAll("[data-tab]").forEach(b =>
        b.classList.remove("active")
      );

      document.querySelectorAll(".panel").forEach(panel =>
        panel.classList.remove("active")
      );

      button.classList.add("active");
      $(name)?.classList.add("active");

      if (name === "stats") updateStats();
      if (name === "history") renderHistory();
    });
  });
}

/* ---------- INDICATORS ---------- */

function getSetting(id, fallback) {
  const value = Number(settings[id] || $(id)?.value || fallback);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function ema(values, period) {
  if (values.length < period) return NaN;

  const k = 2 / (period + 1);
  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

function rsi(values, period = 14) {
  if (values.length <= period) return NaN;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1];
    gains += Math.max(0, change);
    losses += Math.max(0, -change);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];

    avgGain =
      (avgGain * (period - 1) + Math.max(0, change)) / period;

    avgLoss =
      (avgLoss * (period - 1) + Math.max(0, -change)) / period;
  }

  if (avgLoss === 0) return 100;
  if (avgGain === 0) return 0;

  return 100 - 100 / (1 + avgGain / avgLoss);
}

function macd(values) {
  const fastPeriod = getSetting("macdFast", 12);
  const slowPeriod = getSetting("macdSlow", 26);

  if (values.length < slowPeriod + 5) return NaN;

  const fast = ema(values, fastPeriod);
  const slow = ema(values, slowPeriod);

  return fast - slow;
}

/* ---------- ANALYSIS ---------- */

function analyzePrices(prices, source) {
  const values = prices
    .map(Number)
    .filter(v => Number.isFinite(v) && v > 0);

  if (values.length < 30) {
    throw new Error("Kam az kam 30 valid candle prices enter karein.");
  }

  const rsiPeriod = getSetting("rsiPeriod", 14);
  const emaShort = getSetting("ema1", 9);
  const emaMedium = getSetting("ema2", 20);
  const emaLong = getSetting("ema3", 50);
  const emaTrend = getSetting("ema4", 200);

  const rsiValue = rsi(values, rsiPeriod);
  const e9 = ema(values, emaShort);
  const e20 = ema(values, emaMedium);
  const e50 = ema(values, emaLong);
  const e200 = values.length >= emaTrend
    ? ema(values, emaTrend)
    : NaN;

  const macdValue = macd(values);

  const latest = values[values.length - 1];
  const previous = values[values.length - 2];

  const recent = values.slice(-6);
  const older = values.slice(-12, -6);

  const avg = arr =>
    arr.reduce((a, b) => a + b, 0) / arr.length;

  const recentAvg = avg(recent);
  const olderAvg = avg(older);

  let call = 0;
  let put = 0;
  const reasons = [];

  if (e9 > e20 && latest > e9) {
    call += 2;
    reasons.push("Short trend bullish");
  } else if (e9 < e20 && latest < e9) {
    put += 2;
    reasons.push("Short trend bearish");
  }

  if (e20 > e50) {
    call++;
    reasons.push("EMA trend bullish");
  } else if (e20 < e50) {
    put++;
    reasons.push("EMA trend bearish");
  }

  if (rsiValue >= 52 && rsiValue <= 68) {
    call++;
    reasons.push("RSI bullish");
  } else if (rsiValue >= 32 && rsiValue <= 48) {
    put++;
    reasons.push("RSI bearish");
  }

  if (macdValue > 0) {
    call++;
    reasons.push("MACD positive");
  } else if (macdValue < 0) {
    put++;
    reasons.push("MACD negative");
  }

  if (recentAvg > olderAvg) {
    call++;
    reasons.push("Momentum upward");
  } else if (recentAvg < olderAvg) {
    put++;
    reasons.push("Momentum downward");
  }

  if (latest > previous) call += 0.5;
  if (latest < previous) put += 0.5;

  if (Number.isFinite(e200)) {
    if (latest > e200) call += 0.5;
    if (latest < e200) put += 0.5;
  }

  const total = call + put;
  const difference = Math.abs(call - put);

  let direction = "WAIT";
  let confidence = 0;

  if (
    total >= 3 &&
    difference >= 2 &&
    Math.max(call, put) >= 3.5
  ) {
    direction = call > put ? "CALL" : "PUT";

    confidence = Math.round(
      50 + difference / Math.max(total, 1) * 40
    );

    confidence = Math.max(50, Math.min(90, confidence));
  } else {
    confidence = total
      ? Math.round(40 + difference / total * 15)
      : 0;
  }

  return {
    direction,
    confidence,
    call,
    put,
    rsiValue,
    ema9: e9,
    ema20: e20,
    ema50: e50,
    ema200: e200,
    macdValue,
    min: Math.min(...values.slice(-20)),
    max: Math.max(...values.slice(-20)),
    source,
    reasons,
    values
  };
}

/* ---------- SCREENSHOT EXTRACTION ---------- */

function extractCandles(image) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1200 / image.naturalWidth);

  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);

  const ctx = canvas.getContext("2d", {
    willReadFrequently: true
  });

  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  const width = canvas.width;
  const height = canvas.height;

  const pixels = ctx.getImageData(
    0, 0, width, height
  ).data;

  const xStart = Math.floor(width * 0.04);
  const xEnd = Math.floor(width * 0.96);
  const yStart = Math.floor(height * 0.07);
  const yEnd = Math.floor(height * 0.70);

  const columns = [];

  for (let x = xStart; x < xEnd; x++) {
    const ys = [];
    let green = 0;
    let red = 0;

    for (let y = yStart; y < yEnd; y++) {
      const index = (y * width + x) * 4;

      const r = pixels[index];
      const g = pixels[index + 1];
      const b = pixels[index + 2];

      if (g > 75 && g > r * 1.20 && g > b * 1.08) {
        ys.push(y);
        green++;
      } else if (r > 90 && r > g * 1.20 && r > b * 1.12) {
        ys.push(y);
        red++;
      }
    }

    if (ys.length >= 2) {
      columns.push({ x, ys, green, red });
    }
  }

  if (columns.length < 30) {
    throw new Error(
      "Candles detect nahi huay. Clear chart screenshot upload karein."
    );
  }

  const groups = [];
  const gap = Math.max(2, Math.round(width * 0.004));

  for (const column of columns) {
    let group = groups[groups.length - 1];

    if (!group || column.x - group.lastX > gap) {
      group = { columns: [], lastX: column.x };
      groups.push(group);
    }

    group.columns.push(column);
    group.lastX = column.x;
  }

  const candles = [];

  for (const group of groups) {
    if (group.columns.length < 2) continue;

    let green = 0;
    let red = 0;
    const rowHits = new Map();

    for (const col of group.columns) {
      green += col.green;
      red += col.red;

      for (const y of col.ys) {
        rowHits.set(y, (rowHits.get(y) || 0) + 1);
      }
    }

    const rows = [...rowHits.entries()]
      .sort((a, b) => a[0] - b[0]);

    if (rows.length < 3) continue;

    const strongest = Math.max(...rows.map(x => x[1]));
    const threshold = Math.max(2, strongest * 0.5);

    const bodyRows = rows
      .filter(x => x[1] >= threshold)
      .map(x => x[0]);

    if (bodyRows.length < 2) continue;

    const top = bodyRows[0];
    const bottom = bodyRows[bodyRows.length - 1];

    if (bottom - top < 2) continue;

    const bullish = green > red;
    const closeY = bullish ? top : bottom;

    candles.push(height - closeY);
  }

  if (candles.length < 15) {
    throw new Error("Chart se kafi candles detect nahi huay.");
  }

  return candles.slice(-80);
}

/* ---------- DISPLAY ---------- */

function displaySignal(result) {
  lastSignal = result;

  const signal = $("signal");

  signal.textContent = result.direction;
  signal.className = "signal " +
    (result.direction === "CALL"
      ? "call"
      : result.direction === "PUT"
        ? "put"
        : "wait");

  $("confidence").textContent =
    `Confidence score: ${result.confidence}/100 · Win probability nahi`;

  $("confidenceBar").style.width =
    result.confidence + "%";

  $("summary").textContent =
    `${$("pair").value} · ${$("timeframe").value} · ${result.source}`;

  $("rsi").textContent = result.rsiValue.toFixed(2);
  $("macd").textContent = result.macdValue.toFixed(4);
  $("emaShort").textContent =
    `${result.ema9.toFixed(4)} / ${result.ema20.toFixed(4)}`;

  $("emaLong").textContent =
    `${result.ema50.toFixed(4)} / ` +
    (Number.isFinite(result.ema200)
      ? result.ema200.toFixed(4)
      : "N/A");

  $("trend").textContent =
    result.call > result.put
      ? "Bullish"
      : result.put > result.call
        ? "Bearish"
        : "Neutral";

  $("levels").textContent =
    `${result.min.toFixed(4)} / ${result.max.toFixed(4)}`;

  $("pattern").textContent =
    "Analysis source: " + result.source;

  $("explanation").textContent =
    `CALL votes: ${result.call} | PUT votes: ${result.put}. ` +
    (result.reasons.join(". ") || "Clear trend nahi mili.") +
    ". Signal estimate hai, guarantee nahi.";

  $("winBtn").disabled = result.direction === "WAIT";
  $("lossBtn").disabled = result.direction === "WAIT";

  startTimer(Number($("expiry").value) || 60);
}

/* ---------- TIMER ---------- */

function startTimer(seconds) {
  clearInterval(timerInterval);

  timerRemaining = seconds;

  const tick = () => {
    $("countdown").textContent =
      timerRemaining > 0
        ? `Remaining: ${timerRemaining}s`
        : "Timer complete";

    if (timerRemaining <= 0) {
      clearInterval(timerInterval);
      return;
    }

    timerRemaining--;
  };

  tick();
  timerInterval = setInterval(tick, 1000);
}

/* ---------- HISTORY ---------- */

function addHistory(result) {
  history.unshift({
    id: Date.now(),
    date: new Date().toISOString(),
    pair: $("pair").value,
    timeframe: $("timeframe").value,
    signal: result.direction,
    score: result.confidence,
    result: "PENDING",
    rsi: result.rsiValue,
    macd: result.macdValue
  });

  history = history.slice(0, 500);

  saveHistory();
  renderHistory();
  updateStats();
}

function renderHistory() {
  const target = $("historyTable");
  if (!target) return;

  target.innerHTML = "";

  if (!history.length) {
    target.textContent = "No records yet.";
    return;
  }

  const table = document.createElement("table");
  table.className = "history";

  const header = document.createElement("tr");

  ["Date", "Pair", "Signal", "Score", "Result"].forEach(name => {
    const th = document.createElement("th");
    th.textContent = name;
    header.appendChild(th);
  });

  table.appendChild(header);

  history.slice(0, 100).forEach(item => {
    const tr = document.createElement("tr");

    const fields = [
      new Date(item.date).toLocaleString(),
      item.pair || "",
      item.signal || "",
      item.score ?? "",
      item.result || ""
    ];

    fields.forEach(value => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.appendChild(td);
    });

    table.appendChild(tr);
  });

  target.appendChild(table);
}

function recordResult(result) {
  if (!lastSignal || lastSignal.direction === "WAIT") return;

  const item = history.find(x =>
    x.result === "PENDING" &&
    x.id === lastSignal.historyId
  );

  if (item) {
    item.result = result;
  }

  saveHistory();
  renderHistory();
  updateStats();

  $("winBtn").disabled = true;
  $("lossBtn").disabled = true;

  lastSignal = null;
}

function updateStats() {
  const completed = history.filter(x =>
    x.result === "WIN" || x.result === "LOSS"
  );

  const wins = completed.filter(x => x.result === "WIN").length;
  const losses = completed.length - wins;

  const rate = list => {
    const done = list.filter(x =>
      x.result === "WIN" || x.result === "LOSS"
    );

    if (!done.length) return "0%";

    return (
      done.filter(x => x.result === "WIN").length /
      done.length * 100
    ).toFixed(1) + "%";
  };

  $("allTrades").textContent = completed.length;
  $("allWins").textContent = wins;
  $("allLoss").textContent = losses;
  $("allRate").textContent = rate(completed);

  const now = new Date();

  const today = completed.filter(x => {
    const d = new Date(x.date);
    return d.toDateString() === now.toDateString();
  });

  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 7);

  const week = completed.filter(x =>
    new Date(x.date) >= weekStart
  );

  const month = completed.filter(x => {
    const d = new Date(x.date);
    return d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
  });

  $("dayN").textContent = today.length;
  $("weekN").textContent = week.length;
  $("monthN").textContent = month.length;

  $("dayRate").textContent = rate(today);
  $("weekRate").textContent = rate(week);
  $("monthRate").textContent = rate(month);

  let winStreak = 0;
  let lossStreak = 0;

  for (const item of completed) {
    if (item.result === "WIN" && lossStreak === 0) {
      winStreak++;
    } else if (item.result === "LOSS" && winStreak === 0) {
      lossStreak++;
    } else {
      break;
    }
  }

  $("winStreak").textContent = winStreak;
  $("lossStreak").textContent = lossStreak;
}

/* ---------- CSV EXPORT ---------- */

function exportCSV() {
  const rows = [
    ["Date", "Pair", "Timeframe", "Signal", "Score", "Result"]
  ];

  history.forEach(x => {
    rows.push([
      x.date,
      x.pair,
      x.timeframe,
      x.signal,
      x.score,
      x.result
    ]);
  });

  const csv = rows.map(row =>
    row.map(value =>
      '"' + String(value ?? "").replace(/"/g, '""') + '"'
    ).join(",")
  ).join("\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = "trade-abdullah-history.csv";
  a.click();

  URL.revokeObjectURL(url);
}

/* ---------- IMAGE UPLOAD ---------- */

function setupImageUpload() {
  $("image").addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image.");
      return;
    }

    const url = URL.createObjectURL(file);
    $("preview").src = url;
    $("preview").style.display = "block";

    const image = new Image();

    image.onload = () => {
      currentImage = image;
      $("analyzeBtn").disabled = false;
    };

    image.onerror = () => {
      alert("Image open nahi ho saki.");
      $("analyzeBtn").disabled = true;
    };

    image.src = url;
  });

  $("clearImage").addEventListener("click", () => {
    currentImage = null;
    $("image").value = "";
    $("preview").src = "";
    $("preview").style.display = "none";
    $("analyzeBtn").disabled = true;
  });

  $("analyzeBtn").addEventListener("click", () => {
    if (!currentImage) return;

    try {
      const prices = extractCandles(currentImage);

      const result = analyzePrices(
        prices,
        "Approximate screenshot pixel analysis"
      );

      displaySignal(result);
      saveNewSignal(result);

    } catch (error) {
      alert(error.message || "Analysis failed.");
    }
  });
}

/* ---------- MANUAL ANALYSIS ---------- */

function setupManualAnalysis() {
  $("manualBtn").addEventListener("click", () => {
    const values = $("closes").value
      .split(/[,;\s]+/)
      .map(Number)
      .filter(v => Number.isFinite(v) && v > 0);

    try {
      const result = analyzePrices(
        values,
        "Manually entered candle close prices"
      );

      displaySignal(result);
      saveNewSignal(result);

    } catch (error) {
      alert(error.message);
    }
  });
}

function saveNewSignal(result) {
  addHistory(result);

  if (history.length) {
    result.historyId = history[0].id;
    lastSignal = result;
  }
}

/* ---------- RESULT BUTTONS ---------- */

function setupResultButtons() {
  $("winBtn").addEventListener("click", () => recordResult("WIN"));
  $("lossBtn").addEventListener("click", () => recordResult("LOSS"));
}

/* ---------- DELETE HISTORY ---------- */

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
  });

  $("exportBtn").addEventListener("click", exportCSV);
}

/* ---------- SETTINGS ---------- */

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

    saveSettings();
    alert("Settings successfully saved.");
  });
}

/* ---------- LIFETIME LICENSE ---------- */

async function verifyLicense(key, activate = false) {
  const message = $("licenseMsg");
  const button = $("activateLicense");

  if (!key) {
    message.textContent = "License key enter karein.";
    return false;
  }

  message.textContent = "License server se connection ho raha hai...";

  if (button) button.disabled = true;

  try {
    const endpoint = LICENSE_API.replace(/\/$/, "") +
  
