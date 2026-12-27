import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const ea = readFileSync("mt5/SygnaBTCTrader.mq5", "utf8");
const signal = readFileSync("mt5/SygnaBTCSignal.mqh", "utf8");
const bridge = readFileSync("mt5/SygnaBTCBridge.mq5", "utf8");
const worker = readFileSync("workers/mt5-bridge/src/index.ts", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
const paper = readFileSync("src/components/PaperTradingPanel.tsx", "utf8");

const required = [
  [/input string InpSymbol = "BTCUSD\.s"/, "symbol must be BTCUSD.s"],
  [/input ENUM_TIMEFRAMES InpTimeframe = PERIOD_M15/, "timeframe must be M15"],
  [/AccountInfoString\(ACCOUNT_SERVER\) != "JustMarkets-Live6"/, "broker server must be JustMarkets-Live6"],
  [/AccountInfoString\(ACCOUNT_CURRENCY\) != "USD"/, "account currency must be USD"],
  [/input double InpLots = 0\.01/, "default lot must be 0.01"],
  [/input int InpMaxSpreadPoints = 500/, "BTC spread ceiling must be configured"],
  [/if\(InpMaxSpreadPoints <= 0\)/, "EA must fail closed without a spread ceiling"],
  [/input bool InpEnableLiveTrading = true/, "live release must explicitly enable runtime execution"],
  [/if\(InpSymbol != "BTCUSD\.s" \|\| InpTimeframe != PERIOD_M15\)/, "runtime scope lock missing"],
  [/if\(InpLots != 0\.01\)/, "fixed-lot runtime lock missing"],
  [/double g_referenceBalance = 0\.0/, "dynamic broker-day reference balance state missing"],
  [/DailyReferenceKey\(key\)/, "reference balance must be persisted per broker day"],
  [/BuildDailyStartBalance\(reconstructedReference\)/, "broker-day opening balance must be reconstructed from account history"],
  [/ACCOUNT_BALANCE\) - dealsNet - cashFlowNet/, "risk reference must follow broker-day opening balance, not a hard-coded amount"],
  [/GlobalVariableSet\(referenceKey, reconstructedReference\)/, "broker-day reference balance must be persisted"],
  [/SygnaEvaluateBTCSignal\\(InpSymbol,\\s*PERIOD_M15,\\s*InpLots,\\s*InpMaxTradeLossUSD,/, "signal risk budget must use the fixed USD 1.50 cap"],
  [/InpRiskPercent > 0\.25/, "per-trade risk cap cannot exceed provisional 0.25 percent"],
  [/InpDailyLossPercent > 1\.0/, "daily loss cap cannot exceed provisional 1 percent"],
  [/InpMaxSpreadPoints > 500/, "spread cap cannot exceed observed provisional ceiling"],
  [/GlobalVariableSet\(key, reconstructed\)/, "daily baseline persistence missing"],
  [/GlobalVariableSet\(lockKey, 1\.0\)/, "daily lock persistence missing"],
  [/DailyServerHash\(\)/, "broker server must be part of daily key"],
  [/if\(key != g_dailyKey\)/, "daily rollover handling missing"],
  [/HistorySelect\(dayStart, now\)/, "daily baseline history reconstruction missing"],
  [/IsExternalCashFlow\(dealType\)/, "external cash-flow classification missing"],
  [/DEAL_TYPE_BALANCE/, "balance movements must be excluded from trading loss"],
  [/DEAL_TYPE_CREDIT/, "credit movements must be excluded from trading loss"],
  [/DailyCashFlowKey\(key\)/, "daily cash-flow adjustment must be persisted"],
  [/RefreshDailyCashFlow\(refreshedCashFlow\)/, "cash flows must refresh during the broker day"],
  [/cannot persist refreshed cash-flow adjustment/, "refreshed cash flow must persist before gate passes"],
  [/adjustedEquity = equity - g_dayCashFlowNet/, "daily loss must be cash-flow adjusted"],
  [/SYGNA_D_V2_/, "new baseline key version must avoid stale legacy lock/baseline"],
  [/hasBaseline != hasCashFlow/, "partial persisted daily state must fail closed"],
  [/positionTime < dayStart/, "overnight positions must not produce a guessed opening-equity baseline"],
  [/SygnaSymbol="BTCUSD\.s"/, "data bridge must default to BTCUSD.s"],
  [/SygnaTimeframe!=PERIOD_M15/, "data bridge must reject non-M15 timeframe"],
  [/ACCOUNT_SERVER.*JustMarkets-Live6/, "data bridge must reject wrong broker server"],
  [/ACCOUNT_CURRENCY.*USD/, "data bridge must reject non-USD account"],
  [/SygnaToken=="SET_YOUR_WORKER_SECRET"/, "data bridge must reject placeholder ingest token"],
  [/const SYMBOLS=new Set\(\["BTCUSD\.s"\]\)/, "worker must accept BTCUSD.s only"],
  [/\["M15"\]\.includes\(b\.timeframe\)/, "worker must accept M15 candles only"],
  [/BTCUSD\.s market analysis and M15/, "dashboard must describe the locked BTC M15 scope"],
  [/const START_BALANCE = 180/, "paper account must use USD 180 reference balance"],
  [/const quantity = 0\.01/, "paper account must use fixed 0.01 lot"],
  [/const riskBudget = 180 \* 0\.0025/, "paper account must enforce provisional USD 0.45 risk cap"],
  [/riskUsd > riskBudget/, "paper account must reject stop risk above budget"],
  [/FIXED TIMEFRAME/, "dashboard timeframe must be fixed, not selectable"],
  [/GlobalVariableSet\(key, \(double\)signalBar\)/, "closed signal bar must be persisted"],
  [/GlobalVariablesFlush\(\);/, "persistent state must be flushed to disk"],
  [/if\(closedBar <= lastSignalBar\)/, "persisted signal bar must block duplicate evaluation"],
  [/SygnaEvaluateBTCSignal\(InpSymbol,\s*PERIOD_M15,\s*InpLots/, "signal evaluator call missing"],
  [/OrderCalcProfit\(/, "broker-side risk calculation missing"],
  [/invalid indicator.*price data; fail closed/, "MQL signal engine must reject invalid indicator values"],
  [/OrderCalcMargin\(orderType,symbol,lots,marginPrice,requiredMargin\)/, "signal preflight must calculate required margin"],
  [/SygnaPositionBlocksEntry\(symbol,magic,existingPositions,sygnaPositions,manualPositions\)/, "exposure guard must distinguish SYGNA from manual positions and fail closed"],
  [/positionMagic==magic/, "SYGNA-owned positions must block duplicate entries"],
  [/marginOK && volumeOK && tradeModeOK && exposureOK && quoteOK/, "all preflight guards must be required for eligibility"],
  [/ACCOUNT_MARGIN_MODE_RETAIL_HEDGING/, "manual positions may be isolated only on hedging accounts"],
  [/positionMagic==magic/, "SYGNA-owned positions must block duplicate entries"],
  [/manual_or_other/, "manual and other-EA exposure must be diagnosed"],
  [/side=="WAIT"\?"N\/A"/, "WAIT signals must not report directional checks as failures"],
  [/SygnaNormalizePrice\(symbol,stop,false\)/, "BUY stop must be normalized to broker tick size"],
  [/SygnaNormalizePrice\(symbol,stop,true\)/, "SELL stop must be normalized to broker tick size"],
  [/bool stopsOK=/, "SL/TP stop-distance preflight must be enforced"],
  [/targetDistancePoints>=minimumStopPoints/, "TP1 must respect broker minimum stop distance"],
  [/marginOK && volumeOK && tradeModeOK && exposureOK && quoteOK && stopsOK/, "all preflight guards must be required for eligibility"],
  [/SYGNA TRADE ELIGIBILITY/, "signal must explicitly report whether preflight checks pass"],
];

for (const [pattern, message] of required) {
  const source = message.includes("data bridge") ? bridge
    : message.includes("worker") ? worker
    : message.includes("paper account") ? paper
    : message.includes("dashboard") ? app
    : message.includes("signal engine") || message.includes("preflight") || message.includes("exposure guard") || message.includes("manual positions") || message.includes("SYGNA-owned") || message.includes("manual and other-EA") || message.includes("WAIT signals") || message.includes("one-position guard") || message.includes("stop must be normalized") || message.includes("TP1 must") || message.includes("SL/TP stop-distance") || message.includes("signal must explicitly report") ? signal
    : ea;
  assert.match(source, pattern, message);
}

// The order API is intentionally present only in the execution module. It is
// unreachable until BOTH independent release gates are enabled in a separately
// reviewed change. The market-data bridge must never contain order APIs.
assert.match(ea, /Live execution is released; runtime, signal, broker, and risk guards remain mandatory\./,
  "EA entrypoint must accurately describe the guarded execution module");
assert.doesNotMatch(ea, /NO order-submission call/,
  "EA entrypoint must not claim the guarded execution path is absent");
assert.match(signal, /#define SYGNA_LIVE_EXECUTION_RELEASED true/,
  "compile-time live execution release must be enabled");
assert.match(ea, /input bool InpEnableLiveTrading = true/,
  "runtime live execution request must be enabled");
assert.match(ea, /bool dailyOK = DailyLossAllowsNewEntry\(\);/, 
  "daily guard must gate each closed-bar signal evaluation");
assert.match(signal, /if\(!DailyLossAllowsNewEntry\(\)\)/,
  "daily guard must be rechecked immediately before order submission");
assert.match(signal, /if\(!SYGNA_LIVE_EXECUTION_RELEASED\)/,
  "execution function must enforce the compile-time lock");
assert.match(signal, /if\(tradeEligible && liveRequested\)/,
  "signal caller must require explicit runtime permission before execution");
assert.match(signal, /trade\.Buy\(/, "BUY execution path missing");
assert.match(signal, /trade\.Sell\(/, "SELL execution path missing");
assert.match(signal, /SygnaSaveAttempt\(symbol,bar\)/,
  "execution attempt must persist before sending");
assert.match(signal, /OrderCalcProfit\(type,symbol,lots,entry,sl,loss\)/,
  "execution must recalculate exact stop-loss risk at current quote");
assert.match(signal, /OrderCalcMargin\(type,symbol,lots,entry,margin\)/,
  "execution must recalculate margin at current quote");
assert.match(signal, /SYGNA EXECUTION VERIFIED/,
  "execution must verify resulting position and broker-side protection");
assert.match(signal, /if\(!trade\.SetTypeFillingBySymbol\(symbol\)\)/,
  "execution must fail closed if broker filling policy cannot be selected");
assert.match(signal, /trade\.PositionClose\(verifiedTicket\)/,
  "execution must attempt emergency close if a confirmed fill lacks protection");
assert.match(signal, /SYGNA EMERGENCY CLOSE/,
  "emergency close outcome must be logged");
assert.match(ea, /bool liveRequested = \(InpEnableLiveTrading && dailyOK\);/,
  "EA must derive live request from explicit input and daily guard");
assert.match(ea, /InpMaxSpreadPoints,\s*liveRequested,\s*InpMagic/,
  "EA must pass live request and magic to execution evaluator");
assert.doesNotMatch(bridge, /\b(?:OrderSend|OrderSendAsync|PositionOpen|Buy|Sell)\s*\(/,
  "data bridge must never submit orders");
assert.match(ea, /input bool InpEnableLiveTrading = true/,
  "live trading runtime gate must be enabled for release");
console.log("SYGNA MQL safety invariants: PASS (static source checks only; not an MQL5 compile).");
