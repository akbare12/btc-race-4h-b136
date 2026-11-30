import { runBars } from './vendor/makefun-bars.ts';
/* Apex-Ultra V8 V132 - BTC race 4h bot (btc-race-4h-20261129-1500) */
/* L1 anti-chop, L2 trend + pure-LP, L3 scale-in $300/bar, L4 stop -130 / trailing 180, L5 quota engine + probe $173.50 */
const MIC = 1000000n;
const EMA_F = 17, EMA_S = 41, ROC_MIN = 48, PURE_WIN = 22, PURE_MIN = 8, CHASE = 77, RANGE_MIN = 58, ER_MIN = 0.35;
const TRANCHE = 300n * MIC, TARGET = 1000n * MIC, STOP = -130n, TRAIL = 180n, ARM = 30n;
const PROBE = 173500000n, TRIM = 315n * MIC, REBUY = 312n * MIC, COOLDOWN = 12, GATE_BAR = 200, QUOTA = 20;
const SELL_CHUNK = 120n * MIC, SLIP_BUY = 12, SLIP_SELL = 100, DUST = 1n * MIC;
let SYM = 'CBBTC', PS = 5, QS = 8, QSc = 6;
let closes: number[] = [], pure: number[] = [];
let emaF = 0, emaS = 0, filledTrades = 0, entryBar = -1, prevHolding = false, peak = 0n;
let probe: 'idle' | 'buySent' | 'cool' = 'idle', probeId = '', probeBuyBar = -1, probeCoolUntil = -1, probeHolding = false;
let trimmed = false, rebuyDue = false, trimId = '', exiting = false;
function qtyFor(notional: bigint, close: bigint): bigint { return (notional * 10n ** BigInt(QS + PS)) / (close * 10n ** BigInt(QSc)); }
function buy(notional: bigint, id?: string): any { const o: any = { side: 'buy', symbol: SYM, notional_quote_units: notional, max_slippage_bps: SLIP_BUY }; if (id) o.client_id = id; return o; }
function sellQty(qty: bigint, id?: string): any { const o: any = { side: 'sell', symbol: SYM, qty: qty, max_slippage_bps: SLIP_SELL }; if (id) o.client_id = id; return o; }
await runBars({
  onHello(state: any): void { const s = state.hello.symbols && state.hello.symbols[0]; if (s) { SYM = s.symbol; PS = s.price_scale; QS = s.qty_scale; } if (state.hello.capital) QSc = state.hello.capital.quote_scale; },
  onBatch(state: any, batch: any): any[] {
    const i = state.seq - state.warmupBars;
    let probeBuyFilled = false, probeBuyRejected = false, trimRejected = false;
    for (const f of batch.fills) { if (f.status === 'filled') filledTrades++; if (probeId && f.client_id === probeId) { if (f.status === 'filled') probeBuyFilled = true; else if (f.status === 'rejected') probeBuyRejected = true; } if (trimId && f.client_id === trimId && f.status === 'rejected') trimRejected = true; }
    if (trimRejected) { trimmed = false; rebuyDue = false; trimId = ''; }
    if (probe === 'buySent' && probeBuyRejected) { probe = 'cool'; probeCoolUntil = i + COOLDOWN; probeId = ''; }
    if (probe === 'buySent' && probeBuyFilled) { probeHolding = true; probe = 'cool'; probeCoolUntil = i + COOLDOWN; probeId = ''; }
    if (probe === 'buySent' && i - probeBuyBar > 2) { probe = 'cool'; probeCoolUntil = i + COOLDOWN; probeId = ''; }
    const c = state.close(SYM);
    if (c === null || state.warmingUp) return [];
    const cp = Number(c) / 10 ** PS;
    closes.push(cp);
    const dep = state.depthAt(SYM);
    pure.push((dep ? Number(dep[0]) : 0) / Math.sqrt(Number(c)));
    if (emaF === 0) { emaF = cp; emaS = cp; } else { emaF += (cp - emaF) * 2 / (EMA_F + 1); emaS += (cp - emaS) * 2 / (EMA_S + 1); }
    const n = closes.length;
    if (n < 50) return [];
    if (probe === 'cool' && i > probeCoolUntil) probe = 'idle';
    const roc35 = (cp - closes[n - 36]) / closes[n - 36] * 10000;
    const roc10 = (cp - closes[n - 11]) / closes[n - 11] * 10000;
    let hi = -Infinity, lo = Infinity;
    for (let k = n - 30; k < n; k++) { if (closes[k] > hi) hi = closes[k]; if (closes[k] < lo) lo = closes[k]; }
    const range30 = (hi - lo) / cp * 10000;
    let chg = 0;
    for (let k = n - 30; k < n; k++) chg += Math.abs(closes[k] - closes[k - 1]);
    const er30 = chg === 0 ? 0 : Math.abs(cp - closes[n - 31]) / chg;
    const pureRise = pure[n - 1] - pure[n - 1 - PURE_WIN];
    const entryOk = emaF > emaS && roc35 >= ROC_MIN && pureRise >= PURE_MIN && roc10 < CHASE && range30 >= RANGE_MIN && er30 >= ER_MIN;
    const held = state.positions.get(SYM);
    const val = held ? state.value(SYM, held.qty) : 0n;
    const holding = !!held && held.qty > 0n && val >= DUST;
    if (holding && !prevHolding) { entryBar = i; prevHolding = true; peak = 0n; }
    if (!holding) { prevHolding = false; peak = 0n; probeHolding = false; exiting = false; trimmed = false; rebuyDue = false; }
    if (!holding) {
      if (held && held.qty > 0n) return [sellQty(held.qty)];
      if (probe === 'buySent') return [];
      if (entryOk && i >= GATE_BAR && state.cash >= TRANCHE) return [buy(TRANCHE, 't' + i)];
      if (i >= GATE_BAR && filledTrades < QUOTA && probe === 'idle' && state.cash >= PROBE) { probe = 'buySent'; probeId = 'pb' + i; probeBuyBar = i; return [buy(PROBE, probeId)]; }
      return [];
    }
    const cost = held.cost;
    if (probeHolding) return [sellQty(held.qty)];
    const gain = (val - cost) * 10000n / cost;
    const gainUsd = val - cost;
    if (gain > peak) peak = gain;
    if (gain <= STOP) return [sellQty(held.qty)];
    if (peak >= ARM && gain <= peak - TRAIL) return [sellQty(held.qty)];
    if (exiting) { if (val <= SELL_CHUNK) { exiting = false; return [sellQty(held.qty)]; } return [sellQty(qtyFor(SELL_CHUNK, c))]; }
    if (entryBar < 220 && i - entryBar >= 60 && gain < 100n) { exiting = true; if (val <= SELL_CHUNK) { exiting = false; return [sellQty(held.qty)]; } return [sellQty(qtyFor(SELL_CHUNK, c))]; }
    if (!trimmed && gainUsd >= 300n * MIC) { trimmed = true; rebuyDue = true; trimId = 'tr' + i; return [sellQty(qtyFor(TRIM, c), trimId)]; }
    if (rebuyDue) { rebuyDue = false; trimmed = false; if (cost < TARGET && state.cash >= REBUY) return [buy(REBUY, 'rb' + i)]; }
    if (cost + TRANCHE <= TARGET && state.cash >= TRANCHE) return [buy(TRANCHE, 's' + i)];
    return [];
  },
});
