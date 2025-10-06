// server.js — Digital Twin Backend (v2: resposta mais rápida)
const express = require("express");
const cors = require("cors");
const { WebSocketServer } = require("ws");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // serve index.html/dashboard

let CONFIG = { ideal_cycle_ms: 1200, tolerance_ms: 200, vibration_rms_limit: 1.8 };

let lastData = null;
let events = [];
const MAX_EVENTS = 200;
const rolling = { cycle: [], vib: [] };
const WINDOW = 20;
const EMA_ALPHA = 0.35;
let ema = { cycle: null, vib: null };

function pushRolling(arr, val){ arr.push(val); if(arr.length>WINDOW) arr.shift(); }
function setStatusCycle(ms){ const {ideal_cycle_ms,tolerance_ms}=CONFIG; const low=ideal_cycle_ms-tolerance_ms, high=ideal_cycle_ms+tolerance_ms;
  if(ms>=low && ms<=high) return "OK"; if(Math.abs(ms-ideal_cycle_ms)<=tolerance_ms*2) return "WARN"; return "CRIT"; }
function setStatusVib(v){ if(v<=CONFIG.vibration_rms_limit) return "OK"; if(v<=CONFIG.vibration_rms_limit*1.25) return "WARN"; return "CRIT"; }
function addEvent(level,msg){ events.push({ts:Date.now(),level,msg}); if(events.length>MAX_EVENTS) events.shift(); console.log(`[${level}] ${msg}`); }

app.get("/health",(_,res)=>res.send("ok"));
app.get("/last",(_,res)=>res.json(lastData||{}));
app.get("/events",(_,res)=>res.json(events));
app.get("/config",(_,res)=>res.json(CONFIG));
app.post("/config",(req,res)=>{
  const {ideal_cycle_ms,tolerance_ms,vibration_rms_limit}=req.body||{};
  if(ideal_cycle_ms) CONFIG.ideal_cycle_ms=Number(ideal_cycle_ms);
  if(tolerance_ms) CONFIG.tolerance_ms=Number(tolerance_ms);
  if(vibration_rms_limit) CONFIG.vibration_rms_limit=Number(vibration_rms_limit);
  addEvent("INFO",`Config atualizada: ${JSON.stringify(CONFIG)}`);
  broadcast({topic:"twin/config",payload:CONFIG});
  res.json({ok:true,CONFIG});
});

app.post("/data",(req,res)=>{ handleTelemetry({topic:"twin/state",payload:req.body}); res.json({ok:true}); });

const PORT=3000;
const server=app.listen(PORT,()=>console.log(`Servidor rodando em http://localhost:${PORT}`));
const wss=new WebSocketServer({server});

wss.on("connection",(ws)=>{
  ws.send(JSON.stringify({topic:"twin/config",payload:CONFIG}));
  if(lastData) ws.send(JSON.stringify({topic:"twin/summary",payload:buildSummary(lastData)}));
  ws.on("message",(msg)=>{
    try{
      const data=JSON.parse(msg.toString());
      if(data.topic==="twin/config"){
        const {ideal_cycle_ms,tolerance_ms,vibration_rms_limit}=data.payload||{};
        if(ideal_cycle_ms) CONFIG.ideal_cycle_ms=Number(ideal_cycle_ms);
        if(tolerance_ms) CONFIG.tolerance_ms=Number(tolerance_ms);
        if(vibration_rms_limit) CONFIG.vibration_rms_limit=Number(vibration_rms_limit);
        addEvent("INFO",`Config atualizada (WS): ${JSON.stringify(CONFIG)}`);
        broadcast({topic:"twin/config",payload:CONFIG});
      } else if(data.topic==="twin/state"){
        handleTelemetry(data);
      }
    }catch(e){ console.error("WS parse error:", e.message); }
  });
});

function handleTelemetry({payload}){
  if(!payload) return;
  const now=Date.now();
  const d={ ts:payload.ts||now, cycle_ms:Number(payload.cycle_ms||0), vibration_rms:Number(payload.vibration_rms||0),
            top_switch:Number(payload.top_switch||0), base_switch:Number(payload.base_switch||0), rssi:payload.rssi?Number(payload.rssi):null, recv_ts:now };
  pushRolling(rolling.cycle,d.cycle_ms); pushRolling(rolling.vib,d.vibration_rms);
  ema.cycle = ema.cycle==null ? d.cycle_ms : (EMA_ALPHA*d.cycle_ms + (1-EMA_ALPHA)*ema.cycle);
  ema.vib   = ema.vib  ==null ? d.vibration_rms : (EMA_ALPHA*d.vibration_rms + (1-EMA_ALPHA)*ema.vib);
  const cycle_status=setStatusCycle(d.cycle_ms), vib_status=setStatusVib(d.vibration_rms);
  if(cycle_status==="CRIT") addEvent("CRIT",`Ciclo fora: ${d.cycle_ms}ms (ideal ${CONFIG.ideal_cycle_ms}±${CONFIG.tolerance_ms})`);
  if(vib_status==="CRIT") addEvent("CRIT",`Vibração alta: ${d.vibration_rms} RMS (limite ${CONFIG.vibration_rms_limit})`);
  lastData=d; broadcast({topic:"twin/summary",payload:buildSummary(d)});
}

function buildSummary(d){
  const latency_ms=Math.max(0,Date.now()-d.recv_ts);
  return { cycle_ms:d.cycle_ms, cycle_status:setStatusCycle(d.cycle_ms), cycle_avg_ms:avg(rolling.cycle), cycle_ema_ms:round(ema.cycle),
           vibration_rms:d.vibration_rms, vibration_status:setStatusVib(d.vibration_rms), vibration_avg:avg(rolling.vib), vibration_ema:round(ema.vib),
           latency_ms, top_switch:d.top_switch, base_switch:d.base_switch,
           ideal_cycle_ms:CONFIG.ideal_cycle_ms, tolerance_ms:CONFIG.tolerance_ms, vibration_rms_limit:CONFIG.vibration_rms_limit };
}
function avg(arr){ if(!arr.length) return null; return Math.round((arr.reduce((a,b)=>a+b,0)/arr.length)*100)/100; }
function round(v){ if(v==null) return null; return Math.round(v*100)/100; }
function broadcast(o){ const s=JSON.stringify(o); wss.clients.forEach(c=>{ if(c.readyState===1) c.send(s); }); }
