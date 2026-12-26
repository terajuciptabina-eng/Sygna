#include <Trade/Trade.mqh>
#include "SygnaBTCSignal.mqh"

// SYGNA BTCUSD.s / M15 diagnostic build.
// This build deliberately contains NO order-submission call.
input string InpSymbol = "BTCUSD.s";
input ENUM_TIMEFRAMES InpTimeframe = PERIOD_M15;
input double InpLots = 0.01;
input double InpReferenceBalanceUSD = 0.0; // 0 = use current MT5 account balance
input double InpRiskPercent = 0.25;        // provisional diagnostic threshold
input double InpDailyLossPercent = 1.0;    // provisional; not active enforcement yet
input int InpMaxSpreadPoints = 0;          // 0 = diagnostic only; no spread ceiling configured
input bool InpEnableLiveTrading = false;   // retained safety lock; no order API exists here
input ulong InpMagic = 27122601;

int lastDayOfYear = -1;
datetime lastSignalBar = 0;

int OnInit()
{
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
   if(!SymbolSelect(InpSymbol, true))
   {
      Print("SYGNA cannot select ", InpSymbol, " error=", GetLastError());
      return INIT_FAILED;
   }

   EventSetTimer(30);
   PrintContractDiagnostics();
   Print("SYGNA DIAGNOSTIC-ONLY | live=", InpEnableLiveTrading,
         " | symbol=", InpSymbol, " | timeframe=M15 | lots=0.01");
   Print("SYGNA SAFETY | no order-submission function is present in this build.");
   return INIT_SUCCEEDED;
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

   double base=(InpReferenceBalanceUSD>0.0?InpReferenceBalanceUSD:AccountInfoDouble(ACCOUNT_BALANCE));
   PrintFormat("SYGNA PROVISIONAL RISK | reference=%.2f USD | trade_cap=%.4f USD | daily_cap=%.4f USD | daily enforcement=NOT IMPLEMENTED",
      base,base*InpRiskPercent/100.0,base*InpDailyLossPercent/100.0);
   bool volumeOK=(vstep>0.0 && InpLots>=vmin && InpLots<=vmax &&
      MathAbs((InpLots-vmin)/vstep-MathRound((InpLots-vmin)/vstep))<0.000001);
   PrintFormat("SYGNA CHECKS | fixed_0.01_volume=%s | spread_ceiling=%s | BUY_margin=%s | SELL_margin=%s | BUY_profit_calc=%s | SELL_profit_calc=%s",
      volumeOK?"PASS":"FAIL",
      InpMaxSpreadPoints>0?(spread<=InpMaxSpreadPoints?"PASS":"REJECT"):"NOT CONFIGURED",
      buyMarginOK?"PASS":"FAIL",sellMarginOK?"PASS":"FAIL",
      buyLossOK?"PASS":"FAIL",sellLossOK?"PASS":"FAIL");
}

void OnTick()
{
   datetime closedSignalBar=iTime(InpSymbol,InpTimeframe,1);
   if(closedSignalBar<=0 || closedSignalBar==lastSignalBar)
      return;

   // In-memory signal throttle only. Persistent duplicate-entry protection
   // and daily equity-loss enforcement are not yet implemented.
   lastSignalBar=closedSignalBar;
   double base=(InpReferenceBalanceUSD>0.0?InpReferenceBalanceUSD:AccountInfoDouble(ACCOUNT_BALANCE));
   SygnaEvaluateBTCSignal(InpSymbol,InpTimeframe,InpLots,InpRiskPercent,base,InpMaxSpreadPoints);
}
