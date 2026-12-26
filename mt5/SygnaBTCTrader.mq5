#property strict
#property version   "0.100"
#property description "SYGNA BTCUSD.s contract diagnostics and guarded execution scaffold. Live orders disabled."

#include <Trade/Trade.mqh>
#include "SygnaBTCSignal.mqh"

input string InpSymbol = "BTCUSD.s";
input ENUM_TIMEFRAMES InpTimeframe = PERIOD_M15;
input double InpLots = 0.01;
input double InpReferenceBalanceUSD = 0.0; // 0 = use current MT5 account balance
input double InpRiskPercent = 0.25;
input double InpDailyLossPercent = 1.0;
input int InpMaxSpreadPoints = 0; // 0 = report only; set after observing broker spread
input bool InpEnableLiveTrading = false; // Safety lock: do not enable until contract checks + forward test pass
input ulong InpMagic = 27122601;

CTrade trade;
datetime lastBar = 0;
int lastDay = -1;
datetime lastSignalBar = 0;

int OnInit()
{
   if(InpSymbol != "BTCUSD.s" || InpTimeframe != PERIOD_M15)
   {
      Print("SYGNA BLOCKED: this EA is restricted to BTCUSD.s on M15.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(!SymbolSelect(InpSymbol, true))
   {
      Print("SYGNA cannot select ", InpSymbol, " error=", GetLastError());
      return INIT_FAILED;
   }
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetTypeFillingBySymbol(InpSymbol);
   EventSetTimer(30);
   PrintContractDiagnostics();
   Print("SYGNA BTC trader scaffold loaded. LiveTrading=", InpEnableLiveTrading,
         ". No order can be sent by this diagnostic build.");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason) { EventKillTimer(); }

void OnTimer()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   if(dt.day_of_year != lastDay)
   {
      lastDay = dt.day_of_year;
      PrintContractDiagnostics();
   }
}

void PrintContractDiagnostics()
{
   double bid=0, ask=0, tickSize=0, tickValue=0, contract=0;
   double vmin=0, vmax=0, vstep=0, marginInitial=0, marginMaintenance=0;
   long digits=0, stops=0, freeze=0, calcMode=0, tradeMode=0;
   SymbolInfoDouble(InpSymbol, SYMBOL_BID, bid);
   SymbolInfoDouble(InpSymbol, SYMBOL_ASK, ask);
   SymbolInfoDouble(InpSymbol, SYMBOL_TRADE_TICK_SIZE, tickSize);
   SymbolInfoDouble(InpSymbol, SYMBOL_TRADE_TICK_VALUE, tickValue);
   SymbolInfoDouble(InpSymbol, SYMBOL_TRADE_CONTRACT_SIZE, contract);
   SymbolInfoDouble(InpSymbol, SYMBOL_VOLUME_MIN, vmin);
   SymbolInfoDouble(InpSymbol, SYMBOL_VOLUME_MAX, vmax);
   SymbolInfoDouble(InpSymbol, SYMBOL_VOLUME_STEP, vstep);
   SymbolInfoDouble(InpSymbol, SYMBOL_MARGIN_INITIAL, marginInitial);
   SymbolInfoDouble(InpSymbol, SYMBOL_MARGIN_MAINTENANCE, marginMaintenance);
   SymbolInfoInteger(InpSymbol, SYMBOL_DIGITS, digits);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_STOPS_LEVEL, stops);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_FREEZE_LEVEL, freeze);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_CALC_MODE, calcMode);
   SymbolInfoInteger(InpSymbol, SYMBOL_TRADE_MODE, tradeMode);

   double point = SymbolInfoDouble(InpSymbol, SYMBOL_POINT);
   int spreadPoints = (point > 0.0 ? (int)MathRound((ask - bid) / point) : 0);
   double buyMargin = 0.0;
   double sellMargin = 0.0;
   bool buyMarginOK=OrderCalcMargin(ORDER_TYPE_BUY, InpSymbol, InpLots, ask, buyMargin);
   bool sellMarginOK=OrderCalcMargin(ORDER_TYPE_SELL, InpSymbol, InpLots, bid, sellMargin);
   double buyLoss=0, sellLoss=0;
   double testDistance = MathMax(tickSize, MathAbs(ask-bid)*3.0);
   bool buyLossOK=OrderCalcProfit(ORDER_TYPE_BUY, InpSymbol, InpLots, ask, ask-testDistance, buyLoss);
   bool sellLossOK=OrderCalcProfit(ORDER_TYPE_SELL, InpSymbol, InpLots, bid, bid+testDistance, sellLoss);

   PrintFormat("SYGNA SPEC %s | server=%s | account=%s | leverage=1:%d | balance=%.2f %s",
      InpSymbol, AccountInfoString(ACCOUNT_SERVER), AccountInfoString(ACCOUNT_COMPANY),
      (int)AccountInfoInteger(ACCOUNT_LEVERAGE), AccountInfoDouble(ACCOUNT_BALANCE),
      AccountInfoString(ACCOUNT_CURRENCY));
   PrintFormat("SYGNA SYMBOL | bid=%.*f ask=%.*f spread_points=%d digits=%d contract=%.8f tick_size=%.8f tick_value=%.8f",
      (int)digits,bid,(int)digits,ask,spreadPoints,(int)digits,contract,tickSize,tickValue);
   PrintFormat("SYGNA VOLUME | min=%.4f max=%.4f step=%.4f | stops_level=%d freeze_level=%d calc_mode=%d trade_mode=%d",
      vmin,vmax,vstep,(int)stops,(int)freeze,(int)calcMode,(int)tradeMode);
   PrintFormat("SYGNA MARGIN | initial=%.4f maintenance=%.4f | 0.01 BUY calc=%s %.2f | SELL calc=%s %.2f",
      marginInitial,marginMaintenance,buyMarginOK?"OK":"FAIL",buyMargin,sellMarginOK?"OK":"FAIL",sellMargin);
   Print("SYGNA LOSS TEST | adverse_move=", DoubleToString(testDistance, 8));
   Print("SYGNA BUY TEST | calc=", (buyLossOK ? "OK" : "FAIL"),
         " | P/L USD=", DoubleToString(buyLoss, 4),
         " | open=", DoubleToString(ask, (int)digits),
         " | close=", DoubleToString(ask-testDistance, (int)digits));
   Print("SYGNA SELL TEST | calc=", (sellLossOK ? "OK" : "FAIL"),
         " | P/L USD=", DoubleToString(sellLoss, 4),
         " | open=", DoubleToString(bid, (int)digits),
         " | close=", DoubleToString(bid+testDistance, (int)digits));
   double riskBaseBalance = (InpReferenceBalanceUSD > 0.0 ? InpReferenceBalanceUSD : AccountInfoDouble(ACCOUNT_BALANCE));
   double proposedTradeRisk = riskBaseBalance * InpRiskPercent / 100.0;
   double proposedDailyLimit = riskBaseBalance * InpDailyLossPercent / 100.0;
   Print("SYGNA RISK INPUTS | reference_balance=", DoubleToString(riskBaseBalance, 2),
         " USD | risk_percent=", DoubleToString(InpRiskPercent, 3),
         " | trade_risk=", DoubleToString(proposedTradeRisk, 4),
         " USD | daily_loss_percent=", DoubleToString(InpDailyLossPercent, 3),
         " | daily_limit=", DoubleToString(proposedDailyLimit, 4), " USD");
   if(!buyMarginOK || !sellMarginOK || !buyLossOK || !sellLossOK)
      Print("SYGNA WARNING: broker calculation unavailable; live trading must remain disabled.");
}

void OnTick()
{
   datetime currentBar=iTime(InpSymbol,InpTimeframe,0);
   if(currentBar<=0 || currentBar==lastSignalBar) return;
   lastSignalBar=currentBar;
   double riskBalance=(InpReferenceBalanceUSD>0.0?InpReferenceBalanceUSD:AccountInfoDouble(ACCOUNT_BALANCE));
   SygnaEvaluateBTCSignal(InpSymbol,InpTimeframe,InpLots,InpRiskPercent,riskBalance,InpMaxSpreadPoints);
   // Signal-only release: no order-submission function is present.
}
