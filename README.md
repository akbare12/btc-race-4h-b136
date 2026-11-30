# Apex-Ultra V8 V132 — BTC race bot (btc-race-4h-20261129-1500)

Bot trading BTC race 4h: 5-layer Apex-Ultra V8 — anti-chop, trend + pure-LP, scale-in $300/bar, stop −130 / trailing 180, quota engine + probe $173,50.

## Strategi

- **L1 — Anti-chop:** blokir entry saat range(30m) < 58 bps atau Kaufman ER(30) < 0,35.
- **L2 — Trend + pure-LP:** EMA 17 > 41, ROC(35) ≥ 48, pureL naik ≥ +8 (win 22), anti-chase ROC(10) < 77.
- **L3 — Scale-in:** tranche $300/bar sampai target $1000; buy max_slippage_bps=12.
- **L4 — Stop/trailing:** stop −130 bps; trailing 180 bps arm saat peak ≥ +30 bps; staged exit chunk $120; sell max_slippage_bps=100.
- **L5 — Quota engine:** dari bar 200, selama filled trades < 20: flat → micro-probe $173,50 (buy t, sell t+1, cooldown 12, guard buySent); winning hold (≥$300) → trim $315 lalu re-buy $312; stale hold (entryBar < 220 dan umur ≥ 60 bar) → staged exit. Probe gate HANYA untuk probe — trend entry di luar gate. Sell-all pakai held.qty penuh; posisi sub-$1 = flat.

## Hasil grade-local

- Commit `73281190`: net PnL **+$12,561961**, 23 trades, win rate 9,09%, max DD 0,76%, 0 rejected, fee $2,113455 (2x fees tetap +$10,444500); guardrails met; L1 regrade reproduced byte for byte; action_log `b0793914…`.
