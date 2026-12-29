
/* =========================================================
   TRADE WITH ABDULLAH BOT
   Improved analysis + 3-2-1 countdown + NEW SIGNAL blink
   Existing license, history, settings and pairs preserved
========================================================= */

"use strict";

const $ = id => document.getElementById(id);

const LICENSE_API =
  window.AWAIS_LICENSE_API ||
  "https://tradewithabdullah.awaisarshad241245.workers.dev";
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


/* SCORING ENGINE - IMPROVED */


function analyzePrices(values, source, candleData = []) {
  const isScreenshot = String(source).toLowerCase().includes("screenshot");
  const minimum = isScreenshot ? 12 : 3;

  if (!Array.isArray(values) || values.length < minimum) {
    alert("Reliable analysis ke liye kam az kam " + minimum + " values/candles chahiye.");
    return;
  }

  if (values.some(v => !Number.isFinite(v))) {
    alert("Invalid chart data.");
    return;
  }

  const d = calculateIndicators(values);
  const recent = candleData.slice(-8);

  let bullish = 0;
  let bearish = 0;

  // Short-term EMA direction
  if (d.ema1 > d.ema2) bullish += 2;
  else if (d.ema1 < d.ema2) bearish += 2;

  // MACD momentum
  if (d.macd.macd > d.macd.signal) bullish += 1.5;
  else if (d.macd.macd < d.macd.signal) bearish += 1.5;

  // RSI: neutral zone gives no directional points
  if (d.rsi >= 52 && d.rsi < 68) bullish += 1.5;
  else if (d.rsi <= 48 && d.rsi > 32) bearish += 1.5;

  // Recent price movement
  const last = values[values.length - 1];
  const previous = values[values.length - 2];

  if (last > previous) bullish += 0.75;
  else if (last < previous) bearish += 0.75;

  // Overall recent movement
  const lookback = values.slice(-12);
  const first = lookback[0];
  const netMove = last - first;

  let totalMovement = 0;
  for (let i = 1; i < lookback.length; i++) {
    totalMovement += Math.abs(lookback[i] - lookback[i - 1]);
  }

  const efficiency = totalMovement > 0
    ? Math.abs(netMove) / totalMovement
    : 0;

  if (efficiency > 0.25 && netMove > 0) bullish += 1.5;
  else if (efficiency > 0.25 && netMove < 0) bearish += 1.5;

  // Actual detected candle directions
  let greenCount = 0;
  let redCount = 0;

  recent.forEach(c => {
    if (c.direction === "bullish") greenCount++;
    if (c.direction === "bearish") redCount++;
  });

  if (recent.length >= 5) {
    if (greenCount >= 4) bullish += 2;
    else if (redCount >= 4) bearish += 2;
  }

  // Avoid signals against strong RSI extremes
  if (d.rsi >= 75) bullish -= 1.5;
  if (d.rsi <= 25) bearish -= 1.5;

  const difference = bullish - bearish;
  const total = bullish + bearish;
  const agreement = total > 0
    ? Math.abs(difference) / total
    : 0;

  // No forced direction and no automatic tie-break
  let direction = "wait";

  if (
    bullish >= 4.5 &&
    difference >= 2 &&
    netMove > 0 &&
    d.rsi < 75
  ) {
    direction = "call";
  } else if (
    bearish >= 4.5 &&
    difference <= -2 &&
    netMove < 0 &&
    d.rsi > 25
  ) {
    direction = "put";
  }

  const signal =
    direction === "call" ? "BUY" :
    direction === "put" ? "SELL" : "WAIT";

  const confidence = Math.round(
    Math.min(85, 50 + agreement * 35)
  );

  let trend = "Sideways / Mixed";

  if (netMove > 0 && d.ema1 > d.ema2) {
    trend = "Bullish";
  } else if (netMove < 0 && d.ema1 < d.ema2) {
    trend = "Bearish";
  }

  const pair = $("pair")?.value || "Unknown pair";
  const expiry = Number($("expiry")?.value || 60);

  let explanation =
    "BUY score: " + bullish.toFixed(2) +
    " | SELL score: " + bearish.toFixed(2) +
    " | RSI: " + d.rsi.toFixed(1) +
    " | Candle count: " + recent.length + ". ";

  if (direction === "wait") {
    explanation += "Indicators mein strong agreement nahi. Trade avoid karein.";
  } else {
    explanation += "Multiple indicators " + signal + " ko support kar rahe hain.";
  }

  if (d.rsi >= 70) explanation += " RSI overbought.";
  if (d.rsi <= 30) explanation += " RSI oversold.";

  setText("signal", signal);

  const signalEl = $("signal");
  if (signalEl) {
    signalEl.className = "signal " + direction;
    if (direction !== "wait") {
      signalEl.classList.add("new-signal-blink");
    }
  }

  setText("confidence", "Technical score: " + confidence + "%");

  const bar = $("confidenceBar");
  if (bar) bar.style.width = confidence + "%";

  setText("summary", pair + " | " + source + " | " + values.length + " values");
  setText("rsi", d.rsi.toFixed(2));
  setText("macd", d.macd.macd.toFixed(5) + " / " + d.macd.signal.toFixed(5));
  setText("emaShort", d.ema1.toFixed(5) + " / " + d.ema2.toFixed(5));
  setText("emaLong", d.ema3.toFixed(5) + " / " + d.ema4.toFixed(5));
  setText("trend", trend);
  setText("levels", d.support.toFixed(5) + " / " + d.resistance.toFixed(5));
  setText("pattern", "BUY: " + bullish.toFixed(2) + " | SELL: " + bearish.toFixed(2));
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
    levels: d.support.toFixed(5) + " / " + d.resistance.toFixed(5),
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

  if ($("winBtn")) $("winBtn").disabled = signal === "WAIT";
  if ($("lossBtn")) $("lossBtn").disabled = signal === "WAIT";

  startCountdown(expiry);

  setTimeout(() => {
    if (signalEl) signalEl.classList.remove("new-signal-blink");
  }, 5000);
}



/* COUNTDOWN BEFORE ANALYSIS - ASYNC FIX */

function runCountdown(callback) {
  if (analysisBusy) return;

  analysisBusy = true;

  const button = $("analyzeBtn");
  const manualButton = $("manualBtn");

  if (button) button.disabled = true;
  if (manualButton) manualButton.disabled = true;

  let count = 3;

  async function finishAnalysis() {
    setText("signal", "ANALYZING...");

    try {
      await callback();
    } catch (error) {
      console.error("Analysis error:", error);
      alert("Analysis mein error aaya. Dobara try karein.");
    } finally {
      analysisBusy = false;
      if (button) button.disabled = !currentImage;
      if (manualButton) manualButton.disabled = false;
    }
  }

  function tick() {
    if (count > 0) {
      setText("signal", String(count));

      const signalEl = $("signal");
      if (signalEl) {
        signalEl.className = "signal countdown-number";
      }

      count--;
      setTimeout(tick, 1000);
    } else {
      setTimeout(finishAnalysis, 300);
    }
  }

  tick();
}



/* IMPROVED SCREENSHOT CANDLE ANALYZER */


function analyzeScreenshot() {
  if (!currentImage) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const width = Math.min(image.width, 1800);
        const scale = width / image.width;
        const height = Math.round(image.height * scale);

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d", {
          willReadFrequently: true
        });

        if (!ctx) {
          throw new Error("Canvas unavailable");
        }

        ctx.drawImage(image, 0, 0, width, height);

        const pixels = ctx.getImageData(
          0, 0, width, height
        ).data;

        const startX = Math.floor(width * 0.04);
        const endX = Math.floor(width * 0.98);
        const startY = Math.floor(height * 0.08);
        const endY = Math.floor(height * 0.88);

        const columns = [];

        // Detect dominant red/green candle pixels in each column
        for (let x = startX; x < endX; x++) {
          let green = 0;
          let red = 0;

          let greenTop = height;
          let greenBottom = 0;
          let redTop = height;
          let redBottom = 0;

          for (let y = startY; y < endY; y++) {
            const i = (y * width + x) * 4;

            const r = pixels[i];
            const g = pixels[i + 1];
            const b = pixels[i + 2];

            const isGreen =
              g > 65 &&
              g > r * 1.20 &&
              g > b * 1.10;

            const isRed =
              r > 65 &&
              r > g * 1.20 &&
              r > b * 1.10;

            if (isGreen) {
              green++;
              greenTop = Math.min(greenTop, y);
              greenBottom = Math.max(greenBottom, y);
            }

            if (isRed) {
              red++;
              redTop = Math.min(redTop, y);
              redBottom = Math.max(redBottom, y);
            }
          }

          let direction = null;
          let top = 0;
          let bottom = 0;
          let strength = 0;

          if (green >= 3 && green > red * 1.20) {
            direction = "bullish";
            top = greenTop;
            bottom = greenBottom;
            strength = green / Math.max(1, green + red);
          } else if (red >= 3 && red > green * 1.20) {
            direction = "bearish";
            top = redTop;
            bottom = redBottom;
            strength = red / Math.max(1, green + red);
          }

          columns.push({
            x,
            direction,
            top,
            bottom,
            strength
          });
        }

        // Group neighbouring columns belonging to the same candle
        const groups = [];
        let group = null;

        for (const col of columns) {
          if (!col.direction) {
            if (group && col.x - group.lastX > 2) {
              group = null;
            }
            continue;
          }

          if (
            !group ||
            group.direction !== col.direction ||
            col.x - group.lastX > 2
          ) {
            group = {
              direction: col.direction,
              firstX: col.x,
              lastX: col.x,
              top: col.top,
              bottom: col.bottom,
              strengthTotal: col.strength,
              count: 1
            };

            groups.push(group);
          } else {
            group.lastX = col.x;
            group.top = Math.min(group.top, col.top);
            group.bottom = Math.max(group.bottom, col.bottom);
            group.strengthTotal += col.strength;
            group.count++;
          }
        }

        // Reject tiny marks, indicators and unusually wide regions
        const candles = groups
          .filter(g => {
            const candleWidth = g.lastX - g.firstX + 1;
            const candleHeight = g.bottom - g.top;

            return (
              g.count >= 2 &&
              candleWidth <= 18 &&
              candleHeight >= 3
            );
          })
          .map(g => {
            // Approximate candle close based on candle colour
            const closeY =
              g.direction === "bullish"
                ? g.top
                : g.bottom;

            return {
              direction: g.direction,
              strength:
                g.strengthTotal / Math.max(1, g.count),
              close: height - closeY,
              range: g.bottom - g.top
            };
          });

        // Never create artificial candles when detection fails
        if (candles.length < 12) {
          setText("signal", "WAIT");
          setText(
            "explanation",
            "Clear candle detection insufficient. Chart ko zoom karke screenshot lein."
          );

          alert(
            "12 clear candles detect nahi huin. " +
            "Chart ko zoom karke dobara screenshot lein."
          );

          resolve();
          return;
        }

        const recent = candles.slice(-60);
        const values = recent.map(c => c.close);

        if (
          values.length < 12 ||
          values.some(v => !Number.isFinite(v))
        ) {
          throw new Error("Candle data invalid");
        }

        // Send detected candle estimates to existing analysis engine
        analyzePrices(
          values,
          "Screenshot candle estimate",
          recent
        );

        resolve();

      } catch (error) {
        reject(error);
      }
    };

    image.onerror = () => {
      reject(new Error("Screenshot load nahi ho saka."));
    };

    image.src = currentImage;
  });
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

/* IMAGE UPLOAD SYSTEM */

function setupImageUpload() {
  const input = $("image");
  const preview = $("preview");
  const analyzeBtn = $("analyzeBtn");
  const clearBtn = $("clearImage");

  if (!input || !preview) return;

  input.addEventListener("change", () => {
    const file = input.files && input.files[0];

    if (!file) return;

    if (file.type && !file.type.startsWith("image/")) {
      alert("Sirf image select karein.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      currentImage = reader.result;

      preview.src = currentImage;
      preview.style.display = "block";

      if (analyzeBtn) analyzeBtn.disabled = false;
    };

    reader.onerror = () => {
      alert("Image load nahi ho saki. Dobara try karein.");
    };

    reader.readAsDataURL(file);
  });

  clearBtn?.addEventListener("click", () => {
    currentImage = null;
    input.value = "";
    preview.removeAttribute("src");
    preview.style.display = "none";

    if (analyzeBtn) analyzeBtn.disabled = true;
  });

  analyzeBtn?.addEventListener("click", () => {
    if (currentImage) {
      runCountdown(analyzeScreenshot);
    }
  });
}

/* START APP - SAFE INITIALIZATION */

function startApp() {
  // License must initialize first.
  setupLicense();

  if (typeof setupSignalStyle === "function") setupSignalStyle();
  if (typeof setupPairs === "function") setupPairs();
  if (typeof setupTabs === "function") setupTabs();
  if (typeof setupManualAnalysis === "function") setupManualAnalysis();
  if (typeof setupImageUpload === "function") setupImageUpload();
  if (typeof setupResultButtons === "function") setupResultButtons();
  if (typeof setupHistoryButtons === "function") setupHistoryButtons();
  if (typeof setupSettings === "function") setupSettings();
  if (typeof renderHistory === "function") renderHistory();
  if (typeof updateStats === "function") updateStats();
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startApp);
} else {
  startApp();
}
