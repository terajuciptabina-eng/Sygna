import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const ea = readFileSync("mt5/SygnaBTCTrader.mq5", "utf8");
const signal = readFileSync("mt5/SygnaBTCSignal.mqh", "utf8");

const required = [
  [/input string InpSymbol = "BTCUSD\.s"/, "symbol must be BTCUSD.s"],
  [/input ENUM_TIMEFRAMES InpTimeframe = PERIOD_M15/, "timeframe must be M15"],
  [/input double InpReferenceBalanceUSD = 180\\.0/, "risk reference must remain USD 180"],
  [/AccountInfoString\\(ACCOUNT_SERVER\\) != "JustMarkets-Live6"/, "broker server must be JustMarkets-Live6"],
  [/AccountInfoString\\(ACCOUNT_CURRENCY\\) != "USD"/, "account currency must be USD"],
  [/input double InpLots = 0\.01/, "default lot must be 0.01"],
  [/input bool InpEnableLiveTrading = false/, "live trading must default OFF"],
  [/if\(InpSymbol != "BTCUSD\.s" \|\| InpTimeframe != PERIOD_M15\)/, "runtime scope lock missing"],
  [/if\(InpLots != 0\.01\)/, "fixed-lot runtime lock missing"],
  [/GlobalVariableSet\(key, reconstructed\)/, "daily baseline persistence missing"],
  [/GlobalVariableSet\(lockKey, 1\.0\)/, "daily lock persistence missing"],
  [/DailyServerHash\(\)/, "broker server must be part of daily key"],
  [/if\(key != g_dailyKey\)/, "daily rollover handling missing"],
  [/HistorySelect\(dayStart, now\)/, "daily baseline history reconstruction missing"],
  [/if\(!DailyLossAllowsNewEntry\(\)\)/, "daily guard must gate signal evaluation"],
  [/GlobalVariableSet\(key, \(double\)signalBar\)/, "closed signal bar must be persisted"],
  [/GlobalVariablesFlush\(\);/, "persistent state must be flushed to disk"],
  [/if\(closedSignalBar<=persistedBar\)/, "persisted signal bar must block duplicate evaluation"],
  [/SygnaEvaluateBTCSignal\(InpSymbol,InpTimeframe,InpLots/, "signal evaluator call missing"],
  [/OrderCalcProfit\(/, "broker-side risk calculation missing"],
];

for (const [pattern, message] of required) {
  assert.match(ea, pattern, message);
}

assert.doesNotMatch(
  ea + "\n" + signal,
  /\b(?:OrderSend|OrderSendAsync|PositionOpen|Buy|Sell)\s*\(/,
  "diagnostic EA/signal module must not submit orders",
);
assert.doesNotMatch(ea, /input bool InpEnableLiveTrading = true/, "live trading must not be enabled");
console.log("SYGNA MQL safety invariants: PASS (static source checks only; not an MQL5 compile).");
