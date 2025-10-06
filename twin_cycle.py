# twin_cycle.py — simulador de telemetria via WebSocket
# pip install websockets
import asyncio, json, os, random, time
import websockets

WS_URL = os.environ.get("WS_URL", "ws://localhost:3000")
IDEAL_MS = int(os.environ.get("IDEAL_MS", "1200"))
TOL_MS   = int(os.environ.get("TOL_MS", "200"))
VIB_LIM  = float(os.environ.get("VIB_LIM", "1.8"))

def gen_state(t):
  cycle = int(random.gauss(IDEAL_MS, TOL_MS*0.4))
  vib   = max(0.1, random.gauss(1.0, 0.25))
  if random.random() < 0.05: cycle += random.choice([-1,1]) * int(TOL_MS*2.5)
  if random.random() < 0.05: vib *= 1.5
  top = 1 if (t//2)%2==0 else 0
  base= 1-top
  return {
    "ts": int(time.time()*1000),
    "cycle_ms": cycle,
    "vibration_rms": round(vib,2),
    "top_switch": top,
    "base_switch": base,
    "rssi": -55 - int(random.random()*15)
  }

async def main():
  print(f"[sim] conectando em {WS_URL}")
  async with websockets.connect(WS_URL) as ws:
    print("[sim] WS conectado")
    await ws.send(json.dumps({"topic":"twin/config",
                              "payload":{"ideal_cycle_ms":IDEAL_MS,"tolerance_ms":TOL_MS,"vibration_rms_limit":VIB_LIM}}))
    t=0
    while True:
      st = gen_state(t)
      await ws.send(json.dumps({"topic":"twin/state","payload":st}))
      t += 1
      await asyncio.sleep(0.5)

if __name__ == "__main__":
  try:
    asyncio.run(main())
  except KeyboardInterrupt:
    print("\n[sim] encerrado")
