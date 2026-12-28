
/* Trade with Abdullah Bot - Screenshot Analyzer
   Compatible with current index.html.
   Screenshot confidence is a heuristic strength score,
   NOT a measured probability of winning.
*/
'use strict';

const $ = id => document.getElementById(id);

const LICENSE_API = window.AWAIS_LICENSE_API ||
'https://awais-quotex-license.awaisarshad241245.workers.dev';

const HISTORY_KEY = 'aqb_final_history';
const LICENSE_KEY = 'awq_license_key';

const pairs = [
'AUD/CAD OTC','AUD/CHF OTC','AUD/JPY OTC','AUD/NZD OTC','AUD/USD OTC',
'BRL/USD OTC','CAD/CHF OTC','CAD/JPY OTC','CHF/JPY OTC',
'EUR/AUD OTC','EUR/CAD OTC','EUR/CHF OTC','EUR/GBP OTC',
'EUR/JPY OTC','EUR/NZD OTC','EUR/USD OTC',
'GBP/AUD OTC','GBP/CAD OTC','GBP/CHF OTC','GBP/JPY OTC',
'GBP/NZD OTC','GBP/USD OTC',
'NZD/CAD OTC','NZD/CHF OTC','NZD/JPY OTC','NZD/USD OTC',
'ARS/USD OTC','USD/BDT OTC','USD/CAD OTC','USD/CHF OTC',
'USD/COP OTC','USD/DZD OTC','USD/EGP OTC','USD/IDR OTC',
'USD/INR OTC','USD/JPY OTC','USD/MXN OTC','USD/NGN OTC',
'USD/PHP OTC','USD/PKR OTC','USD/ZAR OTC',
'Cosmos (ATO/USD) OTC','Avalanche (AVA/USD) OTC',
'Axie Infinity (AXS/USD) OTC','Bitcoin Cash (BCH/USD) OTC',
'BNB/USD OTC','Bitcoin (BTC/USD) OTC','Dash (DAS/USD) OTC',
'Polkadot (DOT/USD) OTC','Ethereum Classic (ETC/USD) OTC',
'Ethereum (ETH/USD) OTC','Chainlink (LIN/USD) OTC',
'Litecoin (LTC/USD) OTC','Solana (SOL/USD) OTC',
'Toncoin (TON/USD) OTC','TRUMP (TRU/USD) OTC',
'XRP/USD OTC','Zcash (ZEC/USD) OTC',
'UK Brent Oil OTC','US Crude Oil OTC','Silver OTC','Gold OTC'
];

let imageObject = null;
let lastAnalysis = null;
let history = readHistory();
let pendingRecordId = null;

function readHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch (_) {
    return [];
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 500)));
  } catch (_) {
    alert('Phone storage is full; export or clear old history.');
  }
}

function setupPairs() {
  const select = $('pair');
  if (!select) return;

  select.innerHTML = '';

  pairs.forEach(pair => {
    const option = document.createElement('option');
    option.value = pair;
    option.textContent = pair;
    select.appendChild(option);
  });

  select.value = 'EUR/USD OTC';
}

function ema(values, period) {
  if (!values.length) return NaN;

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

    avgGain = (avgGain * (period - 1) + Math.max(0, change)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -change)) / period;
  }

  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;

  return 100 - 100 / (1 + avgGain / avgLoss);
}

function macd(values, fast = 12, slow = 26, signalPeriod = 9) {
  if (values.length < slow + signalPeriod) {
    return { line: NaN, signal: NaN, hist: NaN };
  }

  const fastLine = [];
  const slowLine = [];

  for (let i = 0; i < values.length; i++) {
    fastLine.push(ema(values.slice(0, i + 1), fast));
    slowLine.push(ema(values.slice(0, i + 1), slow));
  }

  const line = fastLine.map((v, i) => v - slowLine[i]);
  const signal = ema(line, signalPeriod);

  return {
    line: line[line.length - 1],
    signal,
    hist: line[line.length - 1] - signal
  };
}

// Screenshot candle detection.
// This estimates candle positions from colored pixels.
// It cannot guarantee exact OHLC values from every screenshot.
function extractCandles(img) {
  const canvas = document.createElement('canvas');

  const scale = Math.min(1, 1500 / img.naturalWidth);

  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));

  const ctx = canvas.getContext('2d', {
    willReadFrequently: true
  });

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const {
    data,
    width: w,
    height: h
  } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const x0 = Math.floor(w * 0.04);
  const x1 = Math.floor(w * 0.94);
  const y0 = Math.floor(h * 0.08);
  const y1 = Math.floor(h * 0.82);

  const isGreen = (r, g, b) =>
    g > 75 && g > r * 1.18 && g > b * 1.05;

  const isRed = (r, g, b) =>
    r > 95 && r > g * 1.18 && r > b * 1.10;

  const columns = [];

  for (let x = x0; x < x1; x++) {
    let ys = [];
    let green = 0;
    let red = 0;

    for (let y = y0; y < y1; y++) {
      const i = (y * w + x) * 4;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      if (isGreen(r, g, b) || isRed(r, g, b)) {
        ys.push(y);

        if (isGreen(r, g, b)) green++;
        else red++;
      }
    }

    if (ys.length >= 2) {
      ys.sort((a, b) => a - b);

      columns.push({
        x,
        y: ys[Math.floor(ys.length / 2)],
        up: green >= red,
        hits: ys.length
      });
    }
  }

  if (columns.length < 25) {
    throw new Error(
      'Candles clear detect nahi huay. Chart ko crop/zoom karke dobara screenshot bhejein.'
    );
  }

  const typicalGap = Math.max(2, Math.round(w * 0.004));
  const groups = [];

  for (const point of columns) {
    let group = groups[groups.length - 1];

    if (!group || point.x - group.lastX > typicalGap) {
      group = {
        points: [],
        lastX: point.x
      };

      groups.push(group);
    }

    group.points.push(point);
    group.lastX = point.x;
  }

  const candles = groups
    .filter(g => g.points.length >= 2)
    .map(g => {
      const ys = g.points.map(p => p.y).sort((a, b) => a - b);

      const upCount = g.points.filter(p => p.up).length;

      return {
        y: ys[Math.floor(ys.length / 2)],
        up: upCount >= g.points.length / 2,
        x: g.points[Math.floor(g.points.length / 2)].x
      };
    });

  if (candles.length < 12) {
    throw new Error(
      'Sirf ' + candles.length +
      ' candle groups mile. Chart ko bara aur clear rakhein.'
    );
  }

  const cleaned = candles.filter((c, i) => {
    if (i === 0 || i === candles.length - 1) return true;

    return Math.abs(c.y - candles[i - 1].y) < h * 0.32;
  });

  if (cleaned.length < 12) {
    throw new Error(
      'Reliable candles kam hain. 30–50 candles wala screenshot use karein.'
    );
  }

  return cleaned.slice(-70).map(c => ({
    close: h - c.y,
    up: c.up,
    x: c.x
  }));
}

// Balanced CALL / PUT analysis.
function analyse(candles) {
  const closes = candles.map(c => c.close);

  if (closes.length < 12) {
    throw new Error('Analysis ke liye candles kam hain.');
  }

  const r = rsi(closes, 14);
  const m = macd(closes, 12, 26, 9);

  const e9 = ema(closes, 9);
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);

  const momentum3 =
    closes[closes.length - 1] -
    closes[Math.max(0, closes.length - 4)];

  const momentum7 =
    closes[closes.length - 1] -
    closes[Math.max(0, closes.length - 8)];

  const recentCandles = candles.slice(-6);

  const candleUps = recentCandles.filter(c => c.up).length;
  const candleDowns = recentCandles.length - candleUps;

  let call = 0;
  let put = 0;

  const reasons = [];

  const vote = (side, weight, reason) => {
    if (side === 'CALL') call += weight;
    else put += weight;

    reasons.push(reason);
  };

  if (Number.isFinite(r)) {
    if (r >= 54 && r < 75) {
      vote('CALL', 1.2, 'RSI bullish zone');
    } else if (r <= 46 && r > 25) {
      vote('PUT', 1.2, 'RSI bearish zone');
    }
  }

  if (Number.isFinite(m.hist)) {
    if (m.hist > 0) {
      vote('CALL', 1.2, 'MACD histogram positive');
    } else if (m.hist < 0) {
      vote('PUT', 1.2, 'MACD histogram negative');
    }
  }

  const lastClose = closes[closes.length - 1];

  if (lastClose > e9 && e9 > e20) {
    vote('CALL', 1.5, 'Price above rising EMA 9/20');
  } else if (lastClose < e9 && e9 < e20) {
    vote('PUT', 1.5, 'Price below falling EMA 9/20');
  }

  if (e20 > e50) {
    vote('CALL', 0.8, 'EMA 20 above EMA 50');
  } else if (e20 < e50) {
    vote('PUT', 0.8, 'EMA 20 below EMA 50');
  }

  if (momentum3 > 0) {
    vote('CALL', 1, 'Short momentum rising');
  } else if (momentum3 < 0) {
    vote('PUT', 1, 'Short momentum falling');
  }

  if (momentum7 > 0) {
    vote('CALL', 0.8, 'Recent movement upward');
  } else if (momentum7 < 0) {
    vote('PUT', 0.8, 'Recent movement downward');
  }

  if (candleUps >= 4) {
    vote('CALL', 0.8, 'Recent candle colors mostly bullish');
  } else if (candleDowns >= 4) {
    vote('PUT', 0.8, 'Recent candle colors mostly bearish');
  }

  const total = call + put;
  const diff = call - put;
  const balance = total ? Math.abs(diff) / total : 0;

  const tail = closes.slice(-20);
  const low = Math.min(...tail);
  const high = Math.max(...tail);

  const range = Math.max(1, high - low);

  const nearLow = (lastClose - low) / range < 0.12;
  const nearHigh = (high - lastClose) / range < 0.12;

  let signal = 'WAIT';

  // Both directions are possible. Weak evidence stays WAIT.
  if (
    candles.length >= 12 &&
    Math.abs(diff) >= 1.4 &&
    balance >= 0.18
  ) {
    signal = diff > 0 ? 'CALL' : 'PUT';
  }

  const warnings = [];

  if (signal === 'CALL' && nearHigh) {
    warnings.push('Recent resistance/upper range qareeb hai');
  }

  if (signal === 'PUT' && nearLow) {
    warnings.push('Recent support/lower range qareeb hai');
  }

  if (r >= 72) warnings.push('RSI overbought risk');
  if (r <= 28) warnings.push('RSI oversold risk');

  if (/OTC/i.test($('pair').value)) {
    warnings.push('OTC price feed broker-specific ho sakti hai');
  }

  if (candles.length < 20) {
    warnings.push('Limited candle sample');
  }

  if (signal === 'CALL' && nearHigh && diff < 2.5) {
    signal = 'WAIT';
  }

  if (signal === 'PUT' && nearLow && -diff < 2.5) {
    signal = 'WAIT';
  }

  // This is signal strength, not actual winning probability.
  let strength = signal === 'WAIT'
    ? 0
    : Math.round(
        52 +
        Math.min(30, balance * 30) +
        Math.min(10, Math.abs(diff) * 2) -
        warnings.length * 2
      );

  strength = signal === 'WAIT'
    ? 0
    : Math.max(52, Math.min(88, strength));

  const explanation = signal === 'WAIT'
    ? 'Indicators mixed/weak hain. Is screenshot par trade force nahi ki gayi.'
    : reasons.join('; ') +
      (warnings.length
        ? '. Caution: ' + warnings.join('; ')
        : '');

  return {
    signal,
    strength,
    r,
    m,
    e9,
    e20,
    e50,
    call,
    put,
    candles: candles.length,
    explanation,
    warnings
  };
}

function showResult(a) {
  lastAnalysis = a;

  $('sig').textContent = a.signal;

  $('sig').className =
    'signal ' +
    (a.signal === 'CALL'
      ? 'call'
      : a.signal === 'PUT'
        ? 'put'
        : 'wait');

  $('score').textContent =
    a.signal === 'WAIT'
      ? 'Signal strength: — · Setup clear nahi'
      : 'Signal strength: ' + a.strength +
        '/100 · win probability nahi';

  $('bar').style.width = a.strength + '%';

  $('summary').textContent =
    $('pair').value + ' · ' +
    $('tf').value + ' · ' +
    a.candles + ' candle groups detected';

  $('details').textContent =
    a.explanation +
    ' | RSI: ' +
    (Number.isFinite(a.r) ? a.r.toFixed(1) : 'N/A') +
    ' | MACD: ' +
    (Number.isFinite(a.m.hist) ? a.m.hist.toFixed(4) : 'N/A') +
    ' | Votes: CALL ' + a.call.toFixed(1) +
    ' / PUT ' + a.put.toFixed(1) +
    '. Screenshot pixels se estimate hai; exact candle data nahi.';

  $('win').disabled = $('loss').disabled = a.signal === 'WAIT';

  pendingRecordId = null;

  if (a.signal !== 'WAIT') {
    const entry = {
      id: Date.now(),
      date: new Date().toISOString(),
      pair: $('pair').value,
      tf: $('tf').value,
      signal: a.signal,
      score: a.strength,
      result: 'PENDING'
    };

    history.unshift(entry);
    history = history.slice(0, 500);

    pendingRecordId = entry.id;

    saveHistory();
    renderHistory();
    renderStats();
  }
}

function renderStats() {
  const finished = history.filter(
    x => x.result === 'WIN' || x.result === 'LOSS'
  );

  const w = finished.filter(x => x.result === 'WIN').length;
  const l = finished.length - w;

  $('total').textContent = finished.length;
  $('wins').textContent = w;
  $('losses').textContent = l;

  $('rate').textContent = finished.length
    ? (100 * w / finished.length).toFixed(1) + '%'
    : '0%';
}

function renderHistory() {
  const host = $('history');

  if (!history.length) {
    host.textContent = 'No records yet.';
    return;
  }

  const table = document.createElement('table');
  table.className = 'history';

  const head = document.createElement('tr');

  ['Date', 'Pair', 'Signal', 'Score', 'Result'].forEach(t => {
    const th = document.createElement('th');
    th.textContent = t;
    head.appendChild(th);
  });

  table.appendChild(head);

  history.slice(0, 30).forEach(item => {
    const tr = document.createElement('tr');

    [
      new Date(item.date).toLocaleString(),
      item.pair || '',
      item.signal || '',
      item.score ?? '',
      item.result || 'PENDING'
    ].forEach(v => {
      const td = document.createElement('td');
      td.textContent = String(v);
      tr.appendChild(td);
    });

    table.appendChild(tr);
  });

  host.innerHTML = '';
  host.appendChild(table);
}

function recordOutcome(result) {
  if (!pendingRecordId) return;

  const item = history.find(x => x.id === pendingRecordId);

  if (!item || item.result !== 'PENDING') return;

  item.result = result;

  saveHistory();
  renderHistory();
  renderStats();

  $('win').disabled = $('loss').disabled = true;

  pendingRecordId = null;
}

function setupUpload() {
  $('file').addEventListener('change', event => {
    const file = event.target.files && event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Image file select karein.');
      return;
    }

    const url = URL.createObjectURL(file);

    $('preview').src = url;
    $('preview').style.display = 'block';

    const image = new Image();

    image.onload = () => {
      imageObject = image;
      $('go').disabled = false;
    };

    image.onerror = () => {
      imageObject = null;
      $('go').disabled = true;
      alert('Image load nahi hui.');
    };

    image.src = url;
  });

  $('go').addEventListener('click', () => {
    if (!imageObject) return;

    $('go').disabled = true;
    $('go').textContent = 'Analysing...';

    try {
      const candles = extractCandles(imageObject);
      const result = analyse(candles);

      showResult(result);
    } catch (error) {
      alert(
        error && error.message
          ? error.message
          : 'Analysis nahi ho saka. Clear screenshot try karein.'
      );
    } finally {
      $('go').disabled = false;
      $('go').textContent = 'Analyze screenshot';
    }
  });
}

// Lifetime license verification.
// Existing license key storage and Worker endpoints are preserved.
function setupLicense() {
  const overlay = document.createElement('div');

  overlay.id = 'licenseOverlay';

  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;' +
    'background:#07101eee;display:none;' +
    'align-items:center;justify-content:center;padding:20px';

  const panel = document.createElement('div');

  panel.style.cssText =
    'width:min(420px,100%);background:#142238;' +
    'border:1px solid #344967;border-radius:16px;' +
    'padding:20px;color:#fff;font:14px system-ui';

  panel.innerHTML =
    '<h2 style="margin-top:0">Trade with Abdullah Bot</h2>' +
    '<p>Enter your lifetime license key.</p>' +
    '<input id="licenseInput" autocomplete="off" ' +
    'placeholder="License key" style="width:100%;padding:12px;' +
    'border-radius:9px;border:1px solid #456;' +
    'background:#091526;color:white">' +
    '<button id="licenseActivate" style="width:100%;padding:12px;' +
    'margin-top:10px;border:0;border-radius:9px;' +
    'background:#2478ee;color:white;font-weight:bold">' +
    'Activate license</button>' +
    '<p id="licenseMessage" style="line-height:1.5"></p>';

  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  const message = $('licenseMessage');

  async function check(key, activate) {
    if (!key) {
      message.textContent = 'License key enter karein.';
      return false;
    }

    message.textContent = 'Checking license...';

    try {
      const response = await fetch(
        LICENSE_API.replace(/\/$/, '') +
        (activate ? '/activate' : '/validate'),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ key })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(
          data.message || 'License verification failed'
        );
      }

      localStorage.setItem(LICENSE_KEY, key.toUpperCase());

      overlay.style.display = 'none';

      return true;

    } catch (error) {
      message.textContent =
        error.message || 'License check failed';

      return false;
    }
  }

  $('licenseActivate').addEventListener('click', () => {
    check($('licenseInput').value.trim(), true);
  });

  const saved = localStorage.getItem(LICENSE_KEY);

  if (saved) {
    $('licenseInput').value = saved;

    check(saved, false).then(ok => {
      if (!ok) overlay.style.display = 'flex';
    });

  } else {
    overlay.style.display = 'flex';
  }
}

setupPairs();
setupUpload();

$('win').addEventListener('click', () => {
  recordOutcome('WIN');
});

$('loss').addEventListener('click', () => {
  recordOutcome('LOSS');
});

$('reset').addEventListener('click', () => {
  if (confirm('Delete all saved trade history on this device?')) {
    history = [];
    saveHistory();
    pendingRecordId = null;
    renderHistory();
    renderStats();
  }
});

renderHistory();
renderStats();
setupLicense();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
