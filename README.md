# Digital Twin – Mentoria Pack

Plataforma enxuta e intuitiva para comparar **ideal vs. tempo real** com **status** e **eventos**.

## Rodar (Windows/Mac/Linux)

```bash
# dentro da pasta do projeto
npm install
npm start
# abra no navegador
http://localhost:3000/index.html
```

### Simulador (sem ESP)
```bash
# terminal 2
pip install websockets
python twin_cycle.py
# (opcional) alterar parâmetros
WS_URL=ws://localhost:3000 IDEAL_MS=900 TOL_MS=150 VIB_LIM=2.0 python twin_cycle.py
```

## Endpoints úteis
- `GET /health` → "ok"
- `GET /config` → configuração atual
- `POST /config` → `{"ideal_cycle_ms":1200,"tolerance_ms":200,"vibration_rms_limit":1.8}`
- `GET /events` → últimos eventos
- `GET /last` → último pacote bruto

## Ajustar o ESP32
No seu sketch, após conectar no Wi-Fi:
```cpp
const char* WS_URL = "ws://IP_DO_SEU_PC:3000"; // use o IP do PC
```
Envie mensagens no tópico `twin/state` com payload:
```json
{
  "ts": 1699999999999,
  "cycle_ms": 1180,
  "vibration_rms": 1.2,
  "top_switch": 1,
  "base_switch": 0,
  "rssi": -62
}
```
E configuração (opcional) no tópico `twin/config`:
```json
{
  "ideal_cycle_ms": 1200,
  "tolerance_ms": 200,
  "vibration_rms_limit": 1.8
}
```
