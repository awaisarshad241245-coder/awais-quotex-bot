
/* =========================================================
   TRADE WITH ABDULLAH BOT
   Complete app.js replacement
   Screenshot analysis + balanced CALL/PUT + WAIT
   Existing local history and lifetime license storage
========================================================= */

"use strict";

const $ = id => document.getElementById(id);

const LICENSE_API =
  window.AWAIS_LICENSE_API ||
  "https://awais-quotex-license.awaisarshad241245.workers.dev";

const HISTORY_KEY = "aqb_final_history";
const LICENSE_KEY = "awq_license_key";

const PAIRS = [
  "EUR/USD OTC","GBP/USD OTC","GBP/JPY OTC","GBP/NZD OTC",
  "EUR/GBP OTC","EUR/JPY OTC","EUR/AUD OTC","EUR/CAD OTC",
  "AUD/USD OTC","AUD/JPY OTC","AUD/CAD OTC","AUD/NZD OTC",
  "NZD/USD OTC","NZD/JPY OTC","NZD/CAD OTC","USD/JPY OTC",
  "USD/CHF OTC","USD/CAD OTC","CAD/JPY OTC","CHF/JPY OTC",
  "GBP/JPY","EUR/USD","GBP/USD","USD/JPY",
  "Gold","Silver","Bitcoin","Ethereum"
];

let history = [];
let currentImage = null;
let lastSignal = null;
let signalTimer = null;
let timerRemaining = 0;

/* ---------- SAFE STORAGE ---------- */

try {
  const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  history = Array.isArray(saved) ? saved : [];
} catch {
  history = [];
}

function saveHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

/* ---------- PAIR SELECT ---------- */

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
}

/* ---------- INDICATORS ---------- */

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
  if (values.length < 35) return NaN;

  const fast = ema(values.slice(-26), 12);
  const slow = ema(values, 26);

  return fast - slow;
}

/* ---------- DIRECTION ANALYSIS ---------- */

function analyzePrices(prices, source) {
  const values = prices.map(Number).filter(Number.isFinite);

  if (values.length < 30) {
    throw new Error("Kam az kam 30 candle values zaroori hain.");
  }

  const rsiValue = rsi(values, 14);
  const ema9 = ema(values, 9);
  const ema20 = ema(values, 20);
  const ema50 = ema(values, 50);
  const ema200 = values.length >= 200 ? ema(values, 200) : NaN;
  const macdValue = macd(values);

  const latest = values[values.length - 1];
  const previous = values[values.length - 2];

  const recent = values.slice(-6);
  const older = values.slice(-12, -6);

  const recentAverage =
    recent.reduce((a, b) => a + b, 0) / recent.length;

  const olderAverage =
    older.reduce((a, b) => a + b, 0) / older.length;

  let call = 0;
  let put = 0;
  const reasons = [];

  // Short trend
  if (ema9 > ema20 && latest > ema9) {
    call += 2;
    reasons.push("Short trend bullish");
  } else if (ema9 < ema20 && latest < ema9) {
    put += 2;
    reasons.push("Short trend bearish");
  }

  // Medium trend
  if (ema20 > ema50) {
    call += 1;
    reasons.push("EMA 20 above EMA 50");
  } else if (ema20 < ema50) {
    put += 1;
    reasons.push("EMA 20 below EMA 50");
  }

  // RSI
  if (rsiValue >= 52 && rsiValue <= 68) {
    call += 1;
    reasons.push("RSI bullish");
  } else if (rsiValue <= 48 && rsiValue >= 32) {
    put += 1;
    reasons.push("RSI bearish");
  }

  // MACD
  if (macdValue > 0) {
    call += 1;
    reasons.push("MACD positive");
  } else if (macdValue < 0) {
    put += 1;
    reasons.push("MACD negative");
  }

  // Recent momentum
  if (recentAverage > olderAverage) {
    call += 1;
    reasons.push("Recent momentum upward");
  } else if (recentAverage < olderAverage) {
    put += 1;
    reasons.push("Recent momentum downward");
  }

  // Last movement
  if (latest > previous) call += 0.5;
  if (latest < previous) put += 0.5;

  // Long trend only when enough observations exist
  if (Number.isFinite(ema200)) {
    if (latest > ema200) call += 0.5;
    if (latest < ema200) put += 0.5;
  }

  const total = call + put;
  const difference = Math.abs(call - put);

  let direction = "WAIT";
  let confidence = 0;

  // Conservative filter: no forced direction.
  if (
    total >= 3 &&
    difference >= 2 &&
    Math.max(call, put) >= 3.5
  ) {
    direction = call > put ? "CALL" : "PUT";
    confidence = Math.round(
      50 + (difference / Math.max(total, 1)) * 40
    );
    confidence = Math.max(50, Math.min(90, confidence));
  } else {
    confidence = total
      ? Math.round(40 + (difference / total) * 15)
      : 0;
  }

  const min = Math.min(...values.slice(-20));
  const max = Math.max(...values.slice(-20));

  return {
    direction,
    confidence,
    call,
    put,
    rsiValue,
    ema9,
    ema20,
    ema50,
    ema200,
    macdValue,
    min,
    max,
    source,
    reasons
  };
}

/* ---------- SCREENSHOT CANDLE EXTRACTION ---------- */

// Approximate colored candle detection.
// This cannot recover exact OHLC values from a screenshot.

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

  // Keep the upper chart region. Exclude lower trading buttons.
  const xStart = Math.floor(width * 0.04);
  const xEnd = Math.floor(width * 0.96);
  const yStart = Math.floor(height * 0.07);
  const yEnd = Math.floor(height * 0.70);

  function greenPixel(r, g, b) {
    return g > 75 && g > r * 1.20 && g > b * 1.08;
  }

  function redPixel(r, g, b) {
    return r > 90 && r > g * 1.20 && r > b * 1.12;
  }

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

      if (greenPixel(r, g, b)) {
        ys.push(y);
        green++;
      } else if (redPixel(r, g, b)) {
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
      "Candles detect nahi huay. Sirf chart area ka clear screenshot upload karein."
    );
  }

  // Join nearby colored columns into candle groups.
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

    // Convert screen Y to price-like upward coordinates.
    const closeY = bullish ? top : bottom;

    candles.push({
      value: height - closeY,
      x: group.columns[Math.floor(group.columns.length / 2)].x
    });
  }

  if (candles.length < 15) {
    throw new Error(
      "Reliable candle groups kam hain. Bara chart screenshot use karein."
    );
  }

  return candles.slice(-80).map(c => c.value);
}

/* ---------- DISPLAY SIGNAL ---------- */

function displaySignal(result) {
  lastSignal = result;

  const signal = $("sig");
  signal.textContent = result.direction;

  signal.className = "signal " +
    (result.direction === "CALL"
      ? "call"
      : result.direction === "PUT"
        ? "put"
        : "wait");

  $("score").textContent =
    `Confidence score: ${result.confidence}/100 · Heuristic only, win probability nahi`;

  $("bar").style.width = result.confidence + "%";

  $("summary").textContent =
    `${$("pair").value} · ${$("tf").value} · ${result.source}`;

  $("details").textContent =
    `Bullish votes: ${result.call} | Bearish votes: ${result.put}\n` +
    `RSI: ${result.rsiValue.toFixed(1)} | ` +
    `EMA 9: ${result.ema9.toFixed(2)} | ` +
    `EMA 20: ${result.ema20.toFixed(2)} | ` +
    `EMA 50: ${result.ema50.toFixed(2)}\n` +
    `MACD: ${result.macdValue.toFixed(4)}\n` +
    `Recent range: ${result.min.toFixed(2)} – ${result.max.toFixed(2)}\n` +
    `Reasons: ${result.reasons.join(", ") || "No clear agreement"}\n` +
    (result.direction === "WAIT"
      ? "Market direction unclear. Wait for better confirmation."
      : "Signal is an estimate only. Verify on demo before trading.");

  $("win").disabled = result.direction === "WAIT";
  $("loss").disabled = result.direction === "WAIT";

  startTimer(60);
}

/* ---------- TIMER ---------- */

function startTimer(seconds) {
  clearInterval(signalTimer);
  timerRemaining = seconds;

  const tick = () => {
    if (timerRemaining <= 0) {
      $("summary").textContent += " · Timer complete";
      clearInterval(signalTimer);
      return;
    }

    timerRemaining--;
  };

  tick();
  signalTimer = setInterval(tick, 1000);
}

/* ---------- HISTORY ---------- */

function addHistory(result) {
  history.unshift({
    id: Date.now(),
    date: new Date().toISOString(),
    pair: $("pair").value,
    tf: $("tf").value,
    signal: result.direction,
    score: result.confidence,
    result: "PENDING"
  });

  history = history.slice(0, 500);
  saveHistory();
  renderHistory();
  updateStats();
}

function renderHistory() {
  const target = $("history");

  if (!history.length) {
    target.textContent = "No records yet.";
    return;
  }

  target.innerHTML = "";

  const table = document.createElement("table");
  table.className = "history";

  table.innerHTML =
    "<tr><th>Date</th><th>Pair</th><th>Signal</th><th>Score</th><th>Result</th></tr>";

  history.slice(0, 50).forEach(item => {
    const tr = document.createElement("tr");

    [
      new Date(item.date).toLocaleString(),
      item.pair || "",
      item.signal || "",
      item.score ?? "",
      item.result || ""
    ].forEach(value => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.appendChild(td);
    });

    table.appendChild(tr);
  });

  target.appendChild(table);
}

function updateStats() {
  const completed = history.filter(
    x => x.result === "WIN" || x.result === "LOSS"
  );

  const wins = completed.filter(x => x.result === "WIN").length;
  const losses = completed.length - wins;

  $("total").textContent = completed.length;
  $("wins").textContent = wins;
  $("losses").textContent = losses;

  $("rate").textContent = completed.length
    ? (wins / completed.length * 100).toFixed(1) + "%"
    : "0%";
}

function recordResult(result) {
  if (!lastSignal || lastSignal.direction === "WAIT") return;

  const item = history.find(
    x => x.result === "PENDING" &&
    x.signal === lastSignal.direction &&
    x.pair === $("pair").value
  );

  if (item) item.result = result;

  saveHistory();
  renderHistory();
  updateStats();

  $("win").disabled = true;
  $("loss").disabled = true;
  lastSignal = null;
}

$("win").onclick = () => recordResult("WIN");
$("loss").onclick = () => recordResult("LOSS");

$("reset").onclick = () => {
  if (!confirm("Kya aap poori trade history delete karna chahte hain?")) {
    return;
  }

  history = [];
  saveHistory();
  renderHistory();
  updateStats();
};

/* ---------- IMAGE UPLOAD ---------- */

$("file").onchange = event => {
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
    $("go").disabled = false;
  };

  image.onerror = () => {
    alert("Image open nahi ho saki.");
    $("go").disabled = true;
  };

  image.src = url;
};

$("go").onclick = () => {
  if (!currentImage) {
    alert("Pehle screenshot upload karein.");
    return;
  }

  try {
    const prices = extractCandles(currentImage);
    const result = analyzePrices(
      prices,
      "Approximate screenshot pixel analysis"
    );

    displaySignal(result);
    addHistory(result);

  } catch (error) {
    alert(error.message || "Analysis failed.");
  }
};

/* ---------- OPTIONAL MANUAL PRICE ANALYSIS ---------- */

function addManualPriceBox() {
  const section = document.createElement("section");
  section.className = "card";

  section.innerHTML = `
    <h2>Optional: Enter candle close prices</h2>
    <p class="muted">
      Oldest to newest, comma-separated. At least 30 values.
    </p>
    <textarea id="manualPrices"
      rows="5"
      style="width:100%;background:#0a1526;color:white;border:1px solid #263750;border-radius:10px;padding:12px"
      placeholder="1.0821, 1.0824, 1.0820, 1.0830"></textarea>
    <button id="manualAnalyze">Analyze entered prices</button>
  `;

  const main = document.querySelector("main");
  main.appendChild(section);

  $("manualAnalyze").onclick = () => {
    const values = $("manualPrices").value
      .split(/[,;\s]+/)
      .map(Number)
      .filter(Number.isFinite);

    try {
      const result = analyzePrices(
        values,
        "Manually entered candle close prices"
      );

      displaySignal(result);
      addHistory(result);

    } catch (error) {
      alert(error.message);
    }
  };
}

/* ---------- LIFETIME LICENSE ---------- */

function createLicenseGate() {
  let gate = document.getElementById("licenseGate");

  if (gate) return gate;

  gate = document.createElement("div");
  gate.id = "licenseGate";

  gate.style.cssText = `
    position:fixed;inset:0;z-index:99999;
    background:#07111f;display:flex;
    align-items:center;justify-content:center;
    padding:20px;color:white;
  `;

  gate.innerHTML = `
    <div style="width:100%;max-width:400px;background:#142238;
      padding:24px;border-radius:16px">
      <h2>Trade with Abdullah Bot</h2>
      <p>Enter your license key to continue.</p>
      <input id="licenseKey" placeholder="Enter license key"
        style="width:100%;padding:13px;border-radius:9px;
        background:#091525;color:white;border:1px solid #345">
      <button id="activateLicense"
        style="width:100%;padding:13px;margin-top:12px">
        Activate License
      </button>
      <p id="licenseMsg" style="font-size:13px"></p>
    </div>
  `;

  document.body.appendChild(gate);
  return gate;
}

async function verifyLicense(key, activate = false) {
  const message = $("licenseMsg");

  if (!key) {
    message.textContent = "License key enter karein.";
    return false;
  }

  message.textContent = "Checking license...";

  try {
    const response = await fetch(
      LICENSE_API.replace(/\/$/, "") +
      (activate ? "/activate" : "/validate"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key })
      }
    );

    const data = await response.json();

    if (!response.ok || !data.ok) {
      throw new Error(data.message || "License verification failed.");
    }

    localStorage.setItem(LICENSE_KEY, key.toUpperCase());

    $("licenseGate").style.display = "none";

    return true;

  } catch (error) {
    message.textContent = error.message;
    return false;
  }
}

function setupLicense() {
  createLicenseGate();

  $("activateLicense").onclick = () =>
    verifyLicense($("licenseKey").value.trim(), true);

  const savedKey = localStorage.getItem(LICENSE_KEY);

  if (savedKey) {
    $("licenseKey").value = savedKey;
    verifyLicense(savedKey, false);
  }
}

/* ---------- START APP ---------- */

function startApp() {
  setupPairs();
  renderHistory();
  updateStats();
  addManualPriceBox();
  setupLicense();

  $("go").disabled = true;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startApp);
} else {
  startApp();
}

/* END OF FILE */
