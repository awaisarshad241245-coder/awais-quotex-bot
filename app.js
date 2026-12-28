
const $=id=>document.getElementById(id);

// Expanded OTC asset list. Availability varies by Quotex account and region.
const pairs=[
"AUD/CAD OTC","AUD/CHF OTC","AUD/JPY OTC","AUD/NZD OTC","AUD/USD OTC",
"BRL/USD OTC","CAD/CHF OTC","CAD/JPY OTC","CHF/JPY OTC",
"EUR/AUD OTC","EUR/CAD OTC","EUR/CHF OTC","EUR/GBP OTC","EUR/JPY OTC","EUR/NZD OTC","EUR/USD OTC",
"GBP/AUD OTC","GBP/CAD OTC","GBP/CHF OTC","GBP/JPY OTC","GBP/NZD OTC","GBP/USD OTC",
"NZD/CAD OTC","NZD/CHF OTC","NZD/JPY OTC","NZD/USD OTC",
"ARS/USD OTC","USD/BDT OTC","USD/CAD OTC","USD/CHF OTC","USD/COP OTC","USD/DZD OTC",
"USD/EGP OTC","USD/IDR OTC","USD/INR OTC","USD/JPY OTC","USD/MXN OTC","USD/NGN OTC","USD/PHP OTC","USD/PKR OTC","USD/ZAR OTC",
"Cosmos (ATO/USD) OTC","Avalanche (AVA/USD) OTC","Axie Infinity (AXS/USD) OTC",
"Bitcoin Cash (BCH/USD) OTC","BNB/USD OTC","Bitcoin (BTC/USD) OTC","Dash (DAS/USD) OTC",
"Polkadot (DOT/USD) OTC","Ethereum Classic (ETC/USD) OTC","Ethereum (ETH/USD) OTC",
"Chainlink (LIN/USD) OTC","Litecoin (LTC/USD) OTC","Solana (SOL/USD) OTC",
"Toncoin (TON/USD) OTC","TRUMP (TRU/USD) OTC","XRP/USD OTC","Zcash (ZEC/USD) OTC",
"UK Brent Oil OTC","US Crude Oil OTC","Silver OTC","Gold OTC"
];

const pairSel=$("pair");
function fillPairs(q=""){
 pairSel.innerHTML="";
 pairs.filter(p=>p.toLowerCase().includes(q.toLowerCase())).forEach(p=>{
  let o=document.createElement("option");
  o.textContent=p;
  pairSel.append(o);
 });
}
fillPairs();
$("pairSearch").oninput=e=>fillPairs(e.target.value);

document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{
 document.querySelectorAll(".tabs button").forEach(x=>x.classList.toggle("active",x===b));
 document.querySelectorAll(".panel").forEach(x=>x.classList.toggle("active",x.id===b.dataset.tab));
 if(b.dataset.tab==="stats")drawStats();
});

let history=JSON.parse(localStorage.getItem("aqb_final_history")||"[]");
let last=null,img=null,timer=null,remaining=0;

const defaults={
 rsiPeriod:14,macdFast:12,macdSlow:26,macdSignal:9,
 ema1:9,ema2:20,ema3:50,ema4:200
};

function settings(){
 let s={};
 Object.keys(defaults).forEach(k=>{
  s[k]=Math.max(2,Math.min(500,Number($(k).value)||defaults[k]));
 });
 return s;
}

function loadSettings(){
 let s=JSON.parse(localStorage.getItem("aqb_settings")||"{}");
 Object.keys(defaults).forEach(k=>$(k).value=s[k]||defaults[k]);
}
loadSettings();

$("saveSettings").onclick=()=>{
 localStorage.setItem("aqb_settings",JSON.stringify(settings()));
 alert("Settings saved on this phone.");
};

function ema(a,p){
 if(!a.length)return NaN;
 let k=2/(p+1),v=a[0];
 for(let i=1;i<a.length;i++)v=a[i]*k+v*(1-k);
 return v;
}

function rsi(a,p){
 if(a.length<=p)return NaN;
 let up=0,dn=0;
 for(let i=1;i<=p;i++){
  let d=a[i]-a[i-1];
  up+=Math.max(0,d);
  dn+=Math.max(0,-d);
 }
 up/=p;
 dn/=p;
 for(let i=p+1;i<a.length;i++){
  let d=a[i]-a[i-1];
  up=(up*(p-1)+Math.max(0,d))/p;
  dn=(dn*(p-1)+Math.max(0,-d))/p;
 }
 return dn===0?100:100-100/(1+up/dn);
}

function macd(a,fast,slow,sig){
 let f=a.map((_,i)=>ema(a.slice(0,i+1),fast));
 let s=a.map((_,i)=>ema(a.slice(0,i+1),slow));
 let line=f.map((v,i)=>v-s[i]);
 let signal=ema(line,sig);
 return{line:line.at(-1),signal,hist:line.at(-1)-signal};
}

// Improved directional analysis.
// Score is a heuristic, not a guaranteed win probability.
function analyzeSeries(closes,source){
 const s=settings();
 const R=rsi(closes,s.rsiPeriod);
 const M=macd(closes,s.macdFast,s.macdSlow,s.macdSignal);
 const E=[s.ema1,s.ema2,s.ema3,s.ema4].map(p=>ema(closes,p));

 const tail=closes.slice(-20);
 const support=Math.min(...tail);
 const resistance=Math.max(...tail);
 const lastClose=closes.at(-1);

 let bullish=0,bearish=0,reasons=[],warnings=[];

 if(R>50){
  bullish++;
  reasons.push("RSI bullish momentum");
 }else if(R<50){
  bearish++;
  reasons.push("RSI bearish momentum");
 }

 if(M.hist>0){
  bullish++;
  reasons.push("MACD histogram positive");
 }else if(M.hist<0){
  bearish++;
  reasons.push("MACD histogram negative");
 }

 if(lastClose>E[0]&&E[0]>E[1]){
  bullish++;
  reasons.push("Price above EMA 9/20");
 }else if(lastClose<E[0]&&E[0]<E[1]){
  bearish++;
  reasons.push("Price below EMA 9/20");
 }

 if(E[1]>E[2]&&E[2]>E[3]){
  bullish++;
  reasons.push("EMA trend bullish");
 }else if(E[1]<E[2]&&E[2]<E[3]){
  bearish++;
  reasons.push("EMA trend bearish");
 }

 const delta=lastClose-closes.at(-Math.min(6,closes.length));

 if(delta>0){
  bullish++;
  reasons.push("Recent movement upward");
 }else if(delta<0){
  bearish++;
  reasons.push("Recent movement downward");
 }

 const recent=closes.slice(-6);
 let upBars=0,downBars=0;

 for(let i=1;i<recent.length;i++){
  if(recent[i]>recent[i-1])upBars++;
  else if(recent[i]<recent[i-1])downBars++;
 }

 if(upBars>downBars)bullish++;
 else if(downBars>upBars)bearish++;

 const isOTC=/OTC/i.test($("pair").value);

 let direction="WAIT";

 if(bullish>bearish)direction="CALL";
 else if(bearish>bullish)direction="PUT";
 else if(delta>0)direction="CALL";
 else if(delta<0)direction="PUT";
 else if(upBars>downBars)direction="CALL";
 else if(downBars>upBars)direction="PUT";

 if(closes.length<30||!isFinite(R)||!isFinite(M.hist)){
  direction="WAIT";
  warnings.push("Analysis data insufficient hai.");
 }

 const range=Math.max(1e-9,resistance-support);
 const nearSupport=(lastClose-support)/range<.12;
 const nearResistance=(resistance-lastClose)/range<.12;

 if(direction==="CALL"&&nearResistance)
  warnings.push("Recent resistance qareeb hai: reversal risk.");

 if(direction==="PUT"&&nearSupport)
  warnings.push("Recent support qareeb hai: bounce risk.");

 if(R>=70)warnings.push("RSI high hai: pullback risk.");
 if(R<=30)warnings.push("RSI low hai: bounce risk.");

 if(isOTC)
  warnings.push("OTC prices broker-generated ho sakti hain; extra caution rakhein.");

 const edge=Math.abs(bullish-bearish);

 const score=direction==="WAIT"?0:
  Math.max(51,Math.min(90,Math.round(50+edge*8-(warnings.length>2?4:0))));

 const patterns=[];
 const d=closes.slice(-5);

 if(d.length>=3){
  let a=d.at(-3),b=d.at(-2),c=d.at(-1);

  if(a>b&&c>b&&c>a)
   patterns.push("Possible bullish close sequence");

  if(a<b&&c<b&&c<a)
   patterns.push("Possible bearish close sequence");

  if(Math.abs(c-b)<Math.abs(b-a)*.15)
   patterns.push("Small movement / indecision");
 }

 if(!patterns.length)
  patterns.push("No clear close-sequence pattern");

 const explanation=
 `${direction}: ${reasons.length?reasons.join("; "):"Indicators mixed hain"}. `+
 `${warnings.join(" ")} RSI ${isFinite(R)?R.toFixed(1):"N/A"}, `+
 `MACD histogram ${isFinite(M.hist)?M.hist.toFixed(5):"N/A"}. `+
 `Support/resistance recent closes se approximate hain.`;

 return{
  direction,score,R,M,E,support,resistance,
  bullish,bearish,patterns,explanation,
  source,closes,reasons,warnings,isOTC
 };
}

function display(a){
 last=a;

 $("signal").textContent=a.direction;
 $("signal").className="signal "+
  (a.direction==="CALL"?"call":a.direction==="PUT"?"put":"wait");

 $("confidence").textContent=
  `Confidence score ${a.score}/100 · heuristic, win probability nahi`;

 $("confidenceBar").style.width=a.score+"%";

 $("summary").textContent=
  `${$("pair").value} · ${$("timeframe").value} · ${a.source}`;

 $("rsi").textContent=isFinite(a.R)?a.R.toFixed(2):"Not enough data";

 $("macd").textContent=isFinite(a.M.line)?
  `${a.M.line.toFixed(4)} / ${a.M.signal.toFixed(4)}`:"—";

 $("emaShort").textContent=a.E.slice(0,2).map(v=>v.toFixed(4)).join(" / ");
 $("emaLong").textContent=a.E.slice(2).map(v=>v.toFixed(4)).join(" / ");

 $("trend").textContent=`${a.bullish} bullish / ${a.bearish} bearish`;
 $("levels").textContent=`S ${a.support.toFixed(4)} · R ${a.resistance.toFixed(4)}`;

 $("pattern").innerHTML="<b>Possible patterns:</b> "+
  a.patterns.map(p=>`<span class=pill>${p}</span>`).join("");

 $("explanation").textContent=a.explanation;

 $("winBtn").disabled=$("lossBtn").disabled=a.direction==="WAIT";

 startTimer(Number($("expiry").value));
}

function startTimer(seconds){
 clearInterval(timer);
 remaining=seconds;

 const tick=()=>{
  $("countdown").textContent=
   `Signal timer: ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,"0")}`;

  if(remaining<=0){
   clearInterval(timer);
   $("countdown").textContent="Timer complete · check candle result";
   return;
  }
  remaining--;
 };

 tick();
 timer=setInterval(tick,1000);
}

function saveSignal(a){
 history.unshift({
  id:Date.now(),
  date:new Date().toISOString(),
  pair:$("pair").value,
  tf:$("timeframe").value,
  signal:a.direction,
  score:a.score,
  rsi:isFinite(a.R)?a.R.toFixed(2):"",
  macd:isFinite(a.M.hist)?a.M.hist.toFixed(5):"",
  result:"PENDING",
  explanation:a.explanation
 });

 history=history.slice(0,500);
 persist();
 renderHistory();
 drawStats();
}

function parseManual(){
 let a=$("closes").value.split(/[,;\s]+/).map(Number).filter(Number.isFinite);

 if(a.length<30){
  alert("Please enter at least 30 valid close prices.");
  return;
 }

 let r=analyzeSeries(a,"Manual close-price calculations");
 display(r);
 saveSignal(r);
}
$("manualBtn").onclick=parseManual;

$("image").onchange=e=>{
 let f=e.target.files[0];
 if(!f)return;

 const fname=f.name.toUpperCase().replace(/[_-]/g," ");
 const match=pairs.find(p=>
  fname.includes(p.toUpperCase().replace(/ OTC/g,""))||
  fname.includes(p.toUpperCase())
 );

 if(match)pairSel.value=match;

 let u=URL.createObjectURL(f);
 $("preview").src=u;
 $("preview").style.display="block";

 img=new Image();
 img.onload=()=>$("analyzeBtn").disabled=false;
 img.src=u;
};

$("clearImage").onclick=()=>{
 img=null;
 $("image").value="";
 $("preview").style.display="none";
 $("analyzeBtn").disabled=true;
};

function extractApprox(im){
 const c=document.createElement("canvas");
 const scale=Math.min(1,1500/im.width);

 c.width=Math.round(im.width*scale);
 c.height=Math.round(im.height*scale);

 const ctx=c.getContext("2d",{willReadFrequently:true});
 ctx.drawImage(im,0,0,c.width,c.height);

 const w=c.width,h=c.height;
 const d=ctx.getImageData(0,0,w,h).data;

 const left=Math.floor(w*.04);
 const right=Math.floor(w*.98);
 const top=Math.floor(h*.04);
 const bottom=Math.floor(h*.88);
 const cols=[];
 const step=Math.max(1,Math.floor((right-left)/240));

 for(let x=left;x<right;x+=step){
  let ys=[],green=0,red=0;

  for(let y=top;y<bottom;y+=2){
   const i=(y*w+x)*4;
   const R=d[i],G=d[i+1],B=d[i+2];
   const bright=Math.max(R,G,B);

   if(bright<65)continue;

   const isGreen=G>R*1.12&&G>B*1.04;
   const isRed=R>G*1.12&&R>B*1.04;

   if(isGreen||isRed){
    ys.push(y);
    if(isGreen)green++;
    else red++;
   }
  }

  if(ys.length>=2){
   ys.sort((a,b)=>a-b);
   cols.push({
    x,
    v:bottom-(ys[Math.floor(ys.length/2)]),
    up:green>=red
   });
  }
 }

 if(cols.length<8)
  throw Error("Screenshot mein candles detect nahi huay. Sirf chart area crop karein, zoom 50–100% rakhein aur green/red candles clear hon.");

 const out=[],n=48;

 for(let i=0;i<n;i++){
  const x=left+(right-left)*i/(n-1);
  let j=0;

  while(j<cols.length-1&&cols[j+1].x<x)j++;

  const a=cols[j];
  const b=cols[Math.min(j+1,cols.length-1)];
  const t=b.x===a.x?0:(x-a.x)/(b.x-a.x);

  out.push(a.v+(b.v-a.v)*t);
 }

 return out;
}

$("analyzeBtn").onclick=()=>{
 try{
  let vals=extractApprox(img);
  let a=analyzeSeries(vals,"Approximate screenshot pixel series");

  a.patterns.push(
   "Screenshot pixel-based candles are approximate; wick/body geometry may be incomplete"
  );

  display(a);
  saveSignal(a);
 }catch(e){
  alert(e.message);
 }
};

function persist(){
 localStorage.setItem("aqb_final_history",JSON.stringify(history));
}

function record(result){
 if(!last)return;

 let item=history.find(x=>
  x.result==="PENDING"&&
  x.signal===last.direction&&
  x.pair===$("pair").value
 );

 if(item)item.result=result;
 else history.unshift({
  date:new Date().toISOString(),
  pair:$("pair").value,
  signal:last.direction,
  score:last.score,
  result
 });

 persist();
 renderHistory();
 drawStats();

 $("winBtn").disabled=$("lossBtn").disabled=true;
 last=null;
}

$("winBtn").onclick=()=>record("WIN");
$("lossBtn").onclick=()=>record("LOSS");

function renderHistory(){
 if(!history.length){
  $("historyTable").textContent="No records yet.";
  return;
 }

 $("historyTable").innerHTML=
  `<table class=history>
   <tr><th>Date</th><th>Pair</th><th>Signal</th><th>Score</th><th>Result</th></tr>
   ${history.slice(0,100).map(x=>
    `<tr>
     <td>${new Date(x.date).toLocaleString()}</td>
     <td>${x.pair}</td>
     <td>${x.signal}</td>
     <td>${x.score}</td>
     <td>${x.result}</td>
    </tr>`
   ).join("")}
  </table>`;
}

function rate(a){
 let done=a.filter(x=>x.result==="WIN"||x.result==="LOSS");

 return done.length?
  (done.filter(x=>x.result==="WIN").length/done.length*100).toFixed(1)+"%":
  "0%";
}

function drawStats(){
 let done=history.filter(x=>x.result==="WIN"||x.result==="LOSS");
 let w=done.filter(x=>x.result==="WIN").length;
 let l=done.length-w;

 $("allTrades").textContent=done.length;
 $("allWins").textContent=w;
 $("allLoss").textContent=l;
 $("allRate").textContent=rate(done);

 let streak=0,type=done[0]?.result;

 for(let x of done){
  if(x.result!==type)break;
  streak++;
 }

 $("winStreak").textContent=type==="WIN"?streak:0;
 $("lossStreak").textContent=type==="LOSS"?streak:0;

 let now=new Date();
 let startWeek=new Date(now);

 startWeek.setDate(now.getDate()-((now.getDay()+6)%7));
 startWeek.setHours(0,0,0,0);

 let startMonth=new Date(now.getFullYear(),now.getMonth(),1);

 let groups=[
  done.filter(x=>new Date(x.date).toDateString()===now.toDateString()),
  done.filter(x=>new Date(x.date)>=startWeek),
  done.filter(x=>new Date(x.date)>=startMonth)
 ];

 ["day","week","month"].forEach((k,i)=>{
  $(k+"N").textContent=groups[i].length;
  $(k+"Rate").textContent=rate(groups[i]);
 });
}

$("exportBtn").onclick=()=>{
 let rows=[
  ["Date","Pair","Timeframe","Signal","Score","RSI","MACD Histogram","Result","Explanation"],
  ...history.map(x=>[
   x.date,x.pair,x.tf,x.signal,x.score,x.rsi,x.macd,x.result,x.explanation||""
  ])
 ];

 let csv=rows.map(r=>
  r.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(",")
 ).join("\n");

 let a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
 a.download="trade-with-abdullah-history.csv";
 a.click();
 URL.revokeObjectURL(a.href);
};

$("deleteHistory").onclick=()=>{
 if(confirm("Delete all screenshot and trade history?")){
  history=[];
  persist();
  renderHistory();
  drawStats();
 }
};

renderHistory();
drawStats();

// Server-verified lifetime licensing. Existing license API preserved.
const LICENSE_API=window.AWAIS_LICENSE_API||"";
const gate=$("licenseGate");
const keyInput=$("licenseKey");
const licenseMsg=$("licenseMsg");

async function verifyLicense(key,activate=false){
 if(!LICENSE_API||LICENSE_API.includes("PASTE_")){
  licenseMsg.textContent="Owner setup pending: license server URL is not configured.";
  return false;
 }

 licenseMsg.textContent="Verifying license…";

 try{
  const r=await fetch(
   LICENSE_API.replace(/\/$/,"")+(activate?"/activate":"/validate"),
   {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({key})
   }
  );

  const d=await r.json();

  if(!r.ok||!d.ok)
   throw Error(d.message||"License verification failed");

  localStorage.setItem("awq_license_key",key.toUpperCase());

  gate.classList.add("hide");
  document.body.classList.remove("locked");

  $("licenseStatus").textContent="Active · Lifetime · Unlimited devices";
  licenseMsg.textContent="License active";

  return true;

 }catch(e){
  licenseMsg.textContent=e.message;
  return false;
 }
}

$("activateLicense").onclick=()=>verifyLicense(keyInput.value.trim(),true);

$("checkLicense").onclick=()=>verifyLicense(
 localStorage.getItem("awq_license_key")||keyInput.value.trim()
);

(async()=>{
 const k=localStorage.getItem("awq_license_key");

 if(k){
  keyInput.value=k;
  await verifyLicense(k);
 }else{
  gate.classList.remove("hide");
  document.body.classList.add("locked");
 }
})();

if("serviceWorker"in navigator){
 addEventListener("load",()=>
  navigator.serviceWorker.register("./sw.js").catch(()=>{})
 );
}
