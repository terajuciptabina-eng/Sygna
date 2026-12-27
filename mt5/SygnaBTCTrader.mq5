#property version "1.002"
#include <Trade/Trade.mqh>
#include "SygnaBTCSignal.mqh"

// SYGNA BTCUSD.s / M15 EA entrypoint.
// Live execution is released; runtime, signal, broker, and risk guards remain mandatory.
input string InpSymbol = "BTCUSD.s";
input ENUM_TIMEFRAMES InpTimeframe = PERIOD_M15;
input double InpLots = 0.01;
input double InpMaxTradeLossUSD = 1.50;   // owner-approved fixed maximum loss per trade in account currency (USD)
input double InpDailyLossPercent = 1.0;    // owner-approved daily equity-loss lock
input int InpMaxSpreadPoints = 500;        // observed JustMarkets BTCUSD.s M15 spread ceiling in points; recalibrate from forward data
input bool InpEnableLiveTrading = true;   // runtime request; compile-time release gate also required
input ulong InpMagic = 27122601;

int lastDayOfYear = -1;
datetime lastSignalBar = 0;
double g_dayStartEquity = 0.0;
double g_referenceBalance = 0.0;
double g_dayCashFlowNet = 0.0;
bool g_dailyBaselineReady = false;
bool g_dailyLossLocked = false;
string g_dailyKey = "";

uint DailyServerHash()
{
   string server = AccountInfoString(ACCOUNT_SERVER);
   uint hash = 2166136261;
   for(int i=0; i<StringLen(server); i++)
      hash = (hash ^ (uint)StringGetCharacter(server,i)) * 16777619;
   return hash;
}

string DailyEquityKey()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   return StringFormat("SYGNA_D_V2_%I64d_%u_%04d%02d%02d",
      AccountInfoInteger(ACCOUNT_LOGIN), DailyServerHash(),
      dt.year, dt.mon, dt.day);
}

string DailyReferenceKey(const string baselineKey)
{
   return baselineKey + "_REF";
}

string DailyLockKey(const string baselineKey)
{
   return baselineKey + "_LOCK";
}

string DailyCashFlowKey(const string baselineKey)
{
   return baselineKey + "_CASH";
}

bool IsExternalCashFlow(const ENUM_DEAL_TYPE dealType)
{
   // Deposits, withdrawals, credit movements, bonuses and corrections change
   // account equity but are not trading losses for the daily-loss guard.
   return (dealType == DEAL_TYPE_BALANCE ||
           dealType == DEAL_TYPE_CREDIT ||
           dealType == DEAL_TYPE_BONUS ||
           dealType == DEAL_TYPE_CORRECTION);
}

string SignalBarKey()
{
   return StringFormat("SYGNA_BAR_%I64d_%u_BTC_M15",
      AccountInfoInteger(ACCOUNT_LOGIN), DailyServerHash());
}

bool PersistSignalBar(const datetime signalBar)
{
   string key = SignalBarKey();
   if(GlobalVariableSet(key, (double)signalBar) == 0)
   {
      Print("SYGNA SIGNAL | cannot persist closed-bar timestamp; skip this evaluation.");
      return false;
   }
   GlobalVariablesFlush();
   lastSignalBar = signalBar;
   return true;
}

bool RefreshDailyCashFlow(double &cashFlowNet)
{
   datetime now = TimeCurrent();
   MqlDateTime dt;
   TimeToStruct(now, dt);
   dt.hour = 0; dt.min = 0; dt.sec = 0;
   datetime dayStart = StructToTime(dt);
   if(!HistorySelect(dayStart, now))
   {
      Print("SYGNA DAILY LOCK | cannot refresh today's cash-flow history; fail closed.");
      return false;
   }

   cashFlowNet = 0.0;
   int total = HistoryDealsTotal();
   for(int i=0; i<total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0) return false;
      ENUM_DEAL_TYPE dealType = (ENUM_DEAL_TYPE)HistoryDealGetInteger(ticket, DEAL_TYPE);
      if(IsExternalCashFlow(dealType))
         cashFlowNet += HistoryDealGetDouble(ticket, DEAL_PROFIT);
   }
   return MathIsValidNumber(cashFlowNet);
}

bool BuildDailyStartEquity(double &baseline, double &cashFlowNet)
{
   datetime now = TimeCurrent();
   MqlDateTime dt;
   TimeToStruct(now, dt);
   dt.hour = 0; dt.min = 0; dt.sec = 0;
   datetime dayStart = StructToTime(dt);
   if(!HistorySelect(dayStart, now))
   {
      Print("SYGNA DAILY LOCK | cannot select today's account history; fail closed.");
      return false;
   }

   double dealsNet = 0.0;
   cashFlowNet = 0.0;
   int total = HistoryDealsTotal();
   for(int i=0; i<total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0) return false;
      ENUM_DEAL_TYPE dealType = (ENUM_DEAL_TYPE)HistoryDealGetInteger(ticket, DEAL_TYPE);
      double profit = HistoryDealGetDouble(ticket, DEAL_PROFIT);
      if(IsExternalCashFlow(dealType))
      {
         // Keep external cash movements separate: they must not trip the loss guard.
         cashFlowNet += profit;
         continue;
      }
      dealsNet += profit;
      dealsNet += HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      dealsNet += HistoryDealGetDouble(ticket, DEAL_SWAP);
      dealsNet += HistoryDealGetDouble(ticket, DEAL_FEE);
   }

   double floatingNet = 0.0;
   for(int p=0; p<PositionsTotal(); p++)
   {
      ulong ticket = PositionGetTicket(p);
      if(ticket == 0) return false;
      datetime positionTime = (datetime)PositionGetInteger(POSITION_TIME);
      if(positionTime < dayStart)
      {
         Print("SYGNA DAILY LOCK | position carried into broker day; exact opening equity cannot be reconstructed safely; fail closed.");
         return false;
      }
      floatingNet += PositionGetDouble(POSITION_PROFIT);
      floatingNet += PositionGetDouble(POSITION_SWAP);
   }

   // Reconstruct start-of-day equity from current equity less today's trading/
   // account P&L, external cash movements and current floating P/L.
   baseline = AccountInfoDouble(ACCOUNT_EQUITY) - dealsNet - cashFlowNet - floatingNet;
   PrintFormat("SYGNA DAILY RECON | deals_net=%.2f cash_flow_net=%.2f floating=%.2f current_equity=%.2f reconstructed_baseline=%.2f",
      dealsNet,cashFlowNet,floatingNet,AccountInfoDouble(ACCOUNT_EQUITY),baseline);
   return (baseline > 0.0 && MathIsValidNumber(baseline) && MathIsValidNumber(cashFlowNet));
}

bool BuildDailyStartBalance(double &referenceBalance)
{
   datetime now = TimeCurrent();
   MqlDateTime dt;
   TimeToStruct(now, dt);
   dt.hour = 0; dt.min = 0; dt.sec = 0;
   datetime dayStart = StructToTime(dt);
   if(!HistorySelect(dayStart, now))
   {
      Print("SYGNA RISK CAPITAL | cannot select today's deal history; fail closed.");
      return false;
   }

   double dealsNet = 0.0;
   double cashFlowNet = 0.0;
   int total = HistoryDealsTotal();
   for(int i=0; i<total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0) return false;
      ENUM_DEAL_TYPE dealType = (ENUM_DEAL_TYPE)HistoryDealGetInteger(ticket, DEAL_TYPE);
      double profit = HistoryDealGetDouble(ticket, DEAL_PROFIT);
      if(IsExternalCashFlow(dealType))
      {
         cashFlowNet += profit;
         continue;
      }
      dealsNet += profit;
      dealsNet += HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      dealsNet += HistoryDealGetDouble(ticket, DEAL_SWAP);
      dealsNet += HistoryDealGetDouble(ticket, DEAL_FEE);
   }

   // Snapshot the broker-day opening balance, not the moving intraday balance.
   // This keeps the per-trade risk budget stable until the next broker day.
   referenceBalance = AccountInfoDouble(ACCOUNT_BALANCE) - dealsNet - cashFlowNet;
   PrintFormat("SYGNA RISK CAPITAL RECON | current_balance=%.2f deals_net=%.2f cash_flow_net=%.2f broker_day_start_balance=%.2f",
      AccountInfoDouble(ACCOUNT_BALANCE),dealsNet,cashFlowNet,referenceBalance);
   return (referenceBalance > 0.0 && MathIsValidNumber(referenceBalance));
}

bool EnsureDailyBaseline()
{
   string key = DailyEquityKey();
   if(key != g_dailyKey)
   {
      // A new broker-server date gets a new baseline and a fresh daily lock state.
      g_dailyKey = key;
      g_dayStartEquity = 0.0;
      g_referenceBalance = 0.0;
      g_dayCashFlowNet = 0.0;
      g_dailyBaselineReady = false;
      g_dailyLossLocked = false;
   }

   string cashKey = DailyCashFlowKey(key);
   string referenceKey = DailyReferenceKey(key);
   string lockKey = DailyLockKey(key);
   if(GlobalVariableCheck(lockKey) && GlobalVariableGet(lockKey) > 0.5)
      g_dailyLossLocked = true;

   bool hasBaseline = GlobalVariableCheck(key);
   bool hasCashFlow = GlobalVariableCheck(cashKey);
   bool hasReference = GlobalVariableCheck(referenceKey);
   if(hasBaseline != hasCashFlow || (!hasBaseline && hasReference))
   {
      Print("SYGNA DAILY LOCK | incomplete persisted baseline state; fail closed.");
      return false;
   }

   if(hasBaseline && hasCashFlow)
   {
      g_dayStartEquity = GlobalVariableGet(key);
      g_dayCashFlowNet = GlobalVariableGet(cashKey);
      if(!hasReference)
      {
         // One-time migration for an already-persisted daily baseline created by v1.001.
         double migratedReference = 0.0;
         if(!BuildDailyStartBalance(migratedReference) ||
            GlobalVariableSet(referenceKey, migratedReference) == 0)
         {
            Print("SYGNA RISK CAPITAL | cannot migrate broker-day reference balance; fail closed.");
            return false;
         }
         GlobalVariablesFlush();
         PrintFormat("SYGNA RISK CAPITAL | migrated broker-day reference balance=%.2f USD",migratedReference);
      }
      g_referenceBalance = GlobalVariableGet(referenceKey);
      g_dailyBaselineReady = (g_dayStartEquity > 0.0 && g_referenceBalance > 0.0 &&
         MathIsValidNumber(g_dayStartEquity) && MathIsValidNumber(g_referenceBalance) &&
         MathIsValidNumber(g_dayCashFlowNet));
      if(!g_dailyBaselineReady)
         Print("SYGNA DAILY LOCK | persisted baseline invalid; fail closed.");
      return g_dailyBaselineReady;
   }

   double reconstructed = 0.0, reconstructedCashFlow = 0.0, reconstructedReference = 0.0;
   if(!BuildDailyStartEquity(reconstructed,reconstructedCashFlow) ||
      !BuildDailyStartBalance(reconstructedReference))
   {
      Print("SYGNA DAILY LOCK | baseline reconstruction failed; fail closed.");
      return false;
   }
   if(GlobalVariableSet(key, reconstructed) == 0 ||
      GlobalVariableSet(cashKey, reconstructedCashFlow) == 0 ||
      GlobalVariableSet(referenceKey, reconstructedReference) == 0)
   {
      Print("SYGNA DAILY LOCK | cannot persist baseline/cash-flow adjustment; fail closed.");
      return false;
   }
   GlobalVariablesFlush();
   g_dayStartEquity = reconstructed;
   g_referenceBalance = reconstructedReference;
   g_dayCashFlowNet = reconstructedCashFlow;
   g_dailyBaselineReady = true;
   PrintFormat("SYGNA DAILY LOCK | persisted start-of-day equity=%.2f %s | risk reference start-of-day balance=%.2f %s",
      g_dayStartEquity, AccountInfoString(ACCOUNT_CURRENCY),
      g_referenceBalance, AccountInfoString(ACCOUNT_CURRENCY));
   return true;
}

bool DailyLossAllowsNewEntry()
{
   // Re-evaluate the broker-server date on every gate call; never reuse yesterday's baseline.
   if(!EnsureDailyBaseline())
      return false;

   if(g_dailyLossLocked)
   {
      Print("SYGNA DAILY LOCK | persisted daily lock is active; no new entry.");
      return false;
   }

   double refreshedCashFlow = 0.0;
   if(!RefreshDailyCashFlow(refreshedCashFlow))
   {
      Print("SYGNA DAILY LOCK | cash-flow refresh failed; no new entry.");
      return false;
   }
   string cashKey = DailyCashFlowKey(g_dailyKey);
   if(GlobalVariableSet(cashKey, refreshedCashFlow) == 0)
   {
      Print("SYGNA DAILY LOCK | cannot persist refreshed cash-flow adjustment; no new entry.");
      return false;
   }
   GlobalVariablesFlush();
   g_dayCashFlowNet = refreshedCashFlow;

   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   double adjustedEquity = equity - g_dayCashFlowNet;
   double loss = MathMax(0.0, g_dayStartEquity - adjustedEquity);
   double limit = g_dayStartEquity * InpDailyLossPercent / 100.0;
   if(InpDailyLossPercent <= 0.0 || !MathIsValidNumber(equity) || limit <= 0.0)
   {
      Print("SYGNA DAILY LOCK | invalid daily loss configuration/equity; fail closed.");
      g_dailyLossLocked = true;
      return false;
   }
   if(loss >= limit)
   {
      g_dailyLossLocked = true;
      string lockKey = DailyLockKey(g_dailyKey);
      if(GlobalVariableSet(lockKey, 1.0) == 0)
      {
         Print("SYGNA DAILY LOCK | cannot persist lock state; fail closed.");
         GlobalVariablesFlush();
         return false;
      }
      GlobalVariablesFlush();
   }

   PrintFormat("SYGNA DAILY EQUITY GUARD | baseline=%.2f equity=%.2f cash_flow=%.2f adjusted_equity=%.2f loss=%.2f limit=%.2f (%.3f%%) | %s",
      g_dayStartEquity, equity, g_dayCashFlowNet, adjustedEquity, loss, limit, InpDailyLossPercent,
      g_dailyLossLocked ? "LOCKED - NO NEW ENTRY" : "PASS");
   return !g_dailyLossLocked;
}

int OnInit()
{
   if(_Symbol != "BTCUSD.s" || _Period != PERIOD_M15)
   {
      Print("SYGNA BLOCKED: attach EA to BTCUSD.s M15 chart only.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(AccountInfoString(ACCOUNT_SERVER) != "JustMarkets-Live6")
   {
      Print("SYGNA BLOCKED: broker server must be JustMarkets-Live6; current=",
         AccountInfoString(ACCOUNT_SERVER));
      return INIT_FAILED;
   }
   if(AccountInfoString(ACCOUNT_CURRENCY) != "USD")
   {
      Print("SYGNA BLOCKED: account currency must be USD; current=",
         AccountInfoString(ACCOUNT_CURRENCY));
      return INIT_FAILED;
   }
   if(InpSymbol != "BTCUSD.s" || InpTimeframe != PERIOD_M15)
   {
      Print("SYGNA BLOCKED: EA scope is BTCUSD.s / M15 only.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(InpLots != 0.01)
   {
      Print("SYGNA BLOCKED: fixed lot must remain 0.01.");
      return INIT_PARAMETERS_INCORRECT;
   }

   if(InpMaxTradeLossUSD <= 0.0 || InpMaxTradeLossUSD > 1.50 ||
      InpDailyLossPercent <= 0.0 || InpDailyLossPercent > 1.0 ||
      InpMaxSpreadPoints <= 0 || InpMaxSpreadPoints > 500)
   {
      Print("SYGNA BLOCKED: per-trade loss cap/daily limits exceed the approved safety envelope.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(!SymbolSelect(InpSymbol, true))
   {
      Print("SYGNA cannot select ", InpSymbol, " error=", GetLastError());
      return INIT_FAILED;
   }

   if(InpMaxSpreadPoints <= 0)
   {
      Print("SYGNA BLOCKED: a positive maximum spread ceiling is required.");
      return INIT_PARAMETERS_INCORRECT;
   }

   if(InpDailyLossPercent <= 0.0)
   {
      Print("SYGNA BLOCKED: InpDailyLossPercent must be greater than zero.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(!EnsureDailyBaseline())
      return INIT_FAILED;

   EventSetTimer(30);
   PrintContractDiagnostics();
   Print("SYGNA EXECUTION STATUS | runtime_live=", InpEnableLiveTrading,
         " | symbol=", InpSymbol, " | timeframe=M15 | lots=0.01");
   Print("SYGNA SAFETY | compile-time release gate=OPEN; live orders still require an eligible signal and all runtime/broker/risk checks.");
   return INIT_SUCCEEDED;
}


// Evaluate each fully closed BTCUSD.s M15 candle once. The runtime and
// compile-time execution gates remain independent and closed by default.
void OnTick()
{
   if(_Symbol != "BTCUSD.s" || _Period != PERIOD_M15) return;
   datetime closedBar = iTime(InpSymbol, PERIOD_M15, 1);
   if(closedBar <= 0) return;

   string barKey = SignalBarKey();
   if(lastSignalBar == 0 && GlobalVariableCheck(barKey))
      lastSignalBar = (datetime)GlobalVariableGet(barKey);
   if(closedBar <= lastSignalBar) return;
   if(!PersistSignalBar(closedBar)) return;

   bool dailyOK = DailyLossAllowsNewEntry();
   bool liveRequested = (InpEnableLiveTrading && dailyOK);
   SygnaEvaluateBTCSignal(InpSymbol, PERIOD_M15, InpLots, InpMaxTradeLossUSD,
      InpMaxSpreadPoints, liveRequested, InpMagic);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   if(dt.day_of_year != lastDayOfYear)
   {
      lastDayOfYear = dt.day_of_year;
      if(!EnsureDailyBaseline())
         Print("SYGNA DAILY LOCK | new-day baseline unavailable; entries remain blocked.");
      else
         PrintFormat("SYGNA DAILY LOCK | active broker day baseline=%.2f %s | lock=%s",
            g_dayStartEquity,AccountInfoString(ACCOUNT_CURRENCY),
            g_dailyLossLocked?"YES":"NO");
      PrintContractDiagnostics();
   }
}

void PrintContractDiagnostics()
{
   double bid=0.0, ask=0.0, tickSize=0.0, tickValue=0.0, contract=0.0;
   double vmin=0.0, vmax=0.0, vstep=0.0;
   long digits=0, stops=0, freeze=0, calcMode=0, tradeMode=0;
   SymbolInfoDouble(InpSymbol, SYMBOL_BID, bid);
   SymbolInfoDouble(InpSymbol, SYMBOL_ASK, ask);
   SymbolInfoDouble(InpSymbol, SYMBOL_TRADE_TICK_SIZE, tickSize);
   SymbolInfoDouble(InpSymbol, SYMBOL_TRADE_TICK_VALUE, tickValue);
   SymbolInfoDouble(InpSymbol, SYMBOL_TRADE_CONTRACT_SIZE, contract);
   SymbolInfoDouble(InpSymbol, SYMBOL_VOLUME_MIN, vmin);
   SymbolInfoDouble(InpSymbol, SYMBOL_VOLUME_MAX, vmax);
   SymbolInfoDouble(InpSymbol, SYMBOL_VOLUME_STEP, vstep);
   SymbolInfoInteger(InpSymbol, SYMBOL_DIGITS, digits);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_STOPS_LEVEL, stops);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_FREEZE_LEVEL, freeze);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_CALC_MODE, calcMode);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_MODE, tradeMode);

   double point=SymbolInfoDouble(InpSymbol, SYMBOL_POINT);
   int spread=(point>0.0 ? (int)MathRound((ask-bid)/point) : -1);
   double buyMargin=0.0, sellMargin=0.0, buyLoss=0.0, sellLoss=0.0;
   bool buyMarginOK=OrderCalcMargin(ORDER_TYPE_BUY,InpSymbol,InpLots,ask,buyMargin);
   bool sellMarginOK=OrderCalcMargin(ORDER_TYPE_SELL,InpSymbol,InpLots,bid,sellMargin);
   double adverse=MathMax(tickSize,MathAbs(ask-bid)*3.0);
   bool buyLossOK=(ask>0.0 && adverse>0.0 &&
      OrderCalcProfit(ORDER_TYPE_BUY,InpSymbol,InpLots,ask,ask-adverse,buyLoss));
   bool sellLossOK=(bid>0.0 && adverse>0.0 &&
      OrderCalcProfit(ORDER_TYPE_SELL,InpSymbol,InpLots,bid,bid+adverse,sellLoss));

   PrintFormat("SYGNA SPEC | symbol=%s | server=%s | company=%s | login=%I64d | leverage=1:%d | balance=%.2f %s | equity=%.2f",
      InpSymbol,AccountInfoString(ACCOUNT_SERVER),AccountInfoString(ACCOUNT_COMPANY),
      AccountInfoInteger(ACCOUNT_LOGIN),(int)AccountInfoInteger(ACCOUNT_LEVERAGE),
      AccountInfoDouble(ACCOUNT_BALANCE),AccountInfoString(ACCOUNT_CURRENCY),
      AccountInfoDouble(ACCOUNT_EQUITY));
   PrintFormat("SYGNA SYMBOL | bid=%.*f ask=%.*f spread_points=%d point=%.*f digits=%d contract=%.8f tick_size=%.8f tick_value=%.8f",
      (int)digits,bid,(int)digits,ask,spread,(int)digits,point,(int)digits,contract,tickSize,tickValue);
   PrintFormat("SYGNA LIMITS | min_lot=%.4f max_lot=%.4f lot_step=%.4f stops=%d freeze=%d calc_mode=%d trade_mode=%d",
      vmin,vmax,vstep,(int)stops,(int)freeze,(int)calcMode,(int)tradeMode);
   PrintFormat("SYGNA MARGIN | BUY=%s %.4f | SELL=%s %.4f | free_margin=%.2f",
      buyMarginOK?"OK":"FAIL",buyMargin,sellMarginOK?"OK":"FAIL",sellMargin,
      AccountInfoDouble(ACCOUNT_MARGIN_FREE));
   PrintFormat("SYGNA ORDERCALCPROFIT | adverse_move=%.8f | BUY=%s result=%.4f | SELL=%s result=%.4f",
      adverse,buyLossOK?"OK":"FAIL",buyLoss,sellLossOK?"OK":"FAIL",sellLoss);

   double base=(g_dailyBaselineReady?g_referenceBalance:0.0);
   double dailyCap=(g_dailyBaselineReady?g_dayStartEquity*InpDailyLossPercent/100.0:0.0);
   PrintFormat("SYGNA PROVISIONAL RISK | reference=%.2f USD (broker-day opening balance) | trade_cap=%.4f USD | day_start_equity=%.4f %s | cash_flow_adjustment=%.4f %s | daily_cap=%.4f %s | daily enforcement=ACTIVE",
      base,InpMaxTradeLossUSD,g_dayStartEquity,AccountInfoString(ACCOUNT_CURRENCY),
      g_dayCashFlowNet,AccountInfoString(ACCOUNT_CURRENCY),
      dailyCap,AccountInfoString(ACCOUNT_CURRENCY));
   bool volumeOK=(vstep>0.0 && InpLots>=vmin && InpLots<=vmax &&
      MathAbs((InpLots-vmin)/vstep-MathRound((InpLots-vmin)/vstep))<0.000001);
   PrintFormat("SYGNA CHECKS | fixed_0.01_volume=%s | spread_ceiling=%s | BUY_margin=%s | SELL_margin=%s | BUY_profit_calc=%s | SELL_profit_calc=%s",
      volumeOK?"PASS":"FAIL",
      InpMaxSpreadPoints>0?(spread<=InpMaxSpreadPoints?"PASS":"REJECT"):"NOT CONFIGURED",
      buyMarginOK?"PASS":"FAIL",sellMarginOK?"PASS":"FAIL",
      buyLossOK?"PASS":"FAIL",sellLossOK?"PASS":"FAIL");
}


