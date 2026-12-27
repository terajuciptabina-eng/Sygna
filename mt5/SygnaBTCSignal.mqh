#ifndef SYGNA_BTC_SIGNAL_MQH
#define SYGNA_BTC_SIGNAL_MQH

#include <Trade/Trade.mqh>
#define SYGNA_LIVE_EXECUTION_RELEASED true

// Implemented by the EA entrypoint; rechecked immediately before any order request.
bool DailyLossAllowsNewEntry();

double SygnaEMA(const double &v[],int n,int p)
{
   if(n<=0) return 0.0;
   double k=2.0/(p+1.0), e=v[0];
   for(int i=1;i<n;i++) e=v[i]*k+e*(1.0-k);
   return e;
}
double SygnaRSI(const double &v[],int n,int p)
{
   if(n<=p) return 50.0;
   double g=0.0,l=0.0;
   for(int i=n-p;i<n;i++){double d=v[i]-v[i-1];if(d>0)g+=d;else l-=d;}
   if(g==0.0 && l==0.0)return 50.0;
   if(l==0.0)return 100.0;
   double rs=g/l;return 100.0-100.0/(1.0+rs);
}
double SygnaATR(const MqlRates &r[],int n,int p)
{
   if(n<2)return 0.0;
   int first=MathMax(1,n-p);double sum=0.0;int used=0;
   for(int i=first;i<n;i++)
   {
      double tr=MathMax(r[i].high-r[i].low,
         MathMax(MathAbs(r[i].high-r[i-1].close),MathAbs(r[i].low-r[i-1].close)));
      sum+=tr;used++;
   }
   return used>0?sum/used:0.0;
}
double SygnaNormalizePrice(const string symbol,const double price,const bool roundUp)
{
   double tickSize=SymbolInfoDouble(symbol,SYMBOL_TRADE_TICK_SIZE);
   int digits=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
   if(tickSize<=0.0) return 0.0;
   double units=price/tickSize;
   double normalized=(roundUp?MathCeil(units):MathFloor(units))*tickSize;
   return NormalizeDouble(normalized,digits);
}


// Hedging accounts can isolate manual positions from SYGNA positions.
// Netting accounts cannot: any existing position on the symbol blocks a new entry.
bool SygnaPositionBlocksEntry(const string symbol,const ulong magic,
   int &symbolPositions,int &sygnaPositions,int &manualPositions)
{
   symbolPositions=0;
   sygnaPositions=0;
   manualPositions=0;
   bool hedging=(AccountInfoInteger(ACCOUNT_MARGIN_MODE)==ACCOUNT_MARGIN_MODE_RETAIL_HEDGING);
   for(int i=0;i<PositionsTotal();i++)
   {
      ulong ticket=PositionGetTicket(i);
      if(ticket==0) return true; // inspection failure: fail closed
      if(PositionGetString(POSITION_SYMBOL)!=symbol) continue;
      symbolPositions++;
      ulong positionMagic=(ulong)PositionGetInteger(POSITION_MAGIC);
      if(positionMagic==magic) sygnaPositions++;
      else manualPositions++;
      if(!hedging || positionMagic==magic) return true;
   }
   return false;
}


void SygnaDeleteChartObjects(const string prefix)
{
   for(int i=ObjectsTotal(0,0,-1)-1;i>=0;i--)
   {
      string name=ObjectName(0,i,0,-1);
      if(StringFind(name,prefix)==0) ObjectDelete(0,name);
   }
}

void SygnaDrawZone(const string name,const string label,const datetime leftTime,
   const datetime rightTime,const double low,const double high,const color zoneColor)
{
   if(low<=0.0 || high<=low || leftTime<=0 || rightTime<=leftTime) return;
   if(ObjectFind(0,name)>=0) ObjectDelete(0,name);
   if(!ObjectCreate(0,name,OBJ_RECTANGLE,0,leftTime,high,rightTime,low))
   {
      PrintFormat("SYGNA CHART | cannot create zone %s; error=%d",name,GetLastError());
      return;
   }
   ObjectSetInteger(0,name,OBJPROP_COLOR,zoneColor);
   ObjectSetInteger(0,name,OBJPROP_STYLE,STYLE_SOLID);
   ObjectSetInteger(0,name,OBJPROP_WIDTH,1);
   ObjectSetInteger(0,name,OBJPROP_FILL,true);
   ObjectSetInteger(0,name,OBJPROP_BACK,true);
   ObjectSetInteger(0,name,OBJPROP_SELECTABLE,false);
   ObjectSetInteger(0,name,OBJPROP_HIDDEN,true);
   string textName=name+"_LABEL";
   if(ObjectFind(0,textName)>=0) ObjectDelete(0,textName);
   if(ObjectCreate(0,textName,OBJ_TEXT,0,rightTime,(low+high)*0.5))
   {
      ObjectSetString(0,textName,OBJPROP_TEXT,label);
      ObjectSetString(0,textName,OBJPROP_FONT,"Arial");
      ObjectSetInteger(0,textName,OBJPROP_FONTSIZE,8);
      ObjectSetInteger(0,textName,OBJPROP_COLOR,zoneColor);
      ObjectSetInteger(0,textName,OBJPROP_ANCHOR,ANCHOR_LEFT);
      ObjectSetInteger(0,textName,OBJPROP_SELECTABLE,false);
      ObjectSetInteger(0,textName,OBJPROP_HIDDEN,true);
   }
}

void SygnaDrawLevels(const string symbol,const ENUM_TIMEFRAMES tf,const MqlRates &rates[],
   const int count,const string side,const double demandLow,const double demandHigh,
   const double supplyLow,const double supplyHigh,const double entryLow,const double entryHigh,
   const double stop,const double tp1,const double tp2,const double tp3)
{
   if(_Symbol!=symbol || _Period!=tf || count<2) return;
   string prefix="SYGNA_M15_";
   SygnaDeleteChartObjects(prefix);
   int seconds=PeriodSeconds(tf);
   if(seconds<=0) seconds=900;
   datetime left=rates[MathMax(0,count-60)].time;
   datetime right=TimeCurrent()+seconds*24;
   SygnaDrawZone(prefix+"DEMAND","DEMAND",left,right,demandLow,demandHigh,clrMediumSeaGreen);
   SygnaDrawZone(prefix+"SUPPLY","SUPPLY",left,right,supplyLow,supplyHigh,clrIndianRed);
   if(side!="WAIT")
   {
      SygnaDrawZone(prefix+"ENTRY","ENTRY "+side,left,right,entryLow,entryHigh,clrMediumPurple);
      // Explicit price levels make SL and targets readable in the MT5 chart.
      double levels[4]={stop,tp1,tp2,tp3};
      string labels[4]={"STOP LOSS","TAKE PROFIT 1","TAKE PROFIT 2","TAKE PROFIT 3"};
      color colors[4]={clrTomato,clrMediumSeaGreen,clrMediumSeaGreen,clrMediumSeaGreen};
      for(int i=0;i<4;i++)
      {
         string lineName=prefix+"LEVEL_"+IntegerToString(i);
         if(ObjectCreate(0,lineName,OBJ_HLINE,0,0,levels[i]))
         {
            ObjectSetInteger(0,lineName,OBJPROP_COLOR,colors[i]);
            ObjectSetInteger(0,lineName,OBJPROP_STYLE,STYLE_DASH);
            ObjectSetInteger(0,lineName,OBJPROP_WIDTH,1);
            ObjectSetInteger(0,lineName,OBJPROP_SELECTABLE,false);
            ObjectSetInteger(0,lineName,OBJPROP_HIDDEN,true);
            ObjectSetString(0,lineName,OBJPROP_TEXT,labels[i]);
         }
      }
   }
   ChartRedraw(0);
   PrintFormat("SYGNA CHART | zones drawn on %s %s | demand=%.2f..%.2f supply=%.2f..%.2f",
      symbol,EnumToString(tf),demandLow,demandHigh,supplyLow,supplyHigh);
}

bool SygnaAttemptExists(const string symbol,const datetime bar)
{
   string key=StringFormat("SYGNA_ATTEMPT_%I64d_%s_%I64d",AccountInfoInteger(ACCOUNT_LOGIN),symbol,(long)bar);
   return GlobalVariableCheck(key);
}
bool SygnaSaveAttempt(const string symbol,const datetime bar)
{
   string key=StringFormat("SYGNA_ATTEMPT_%I64d_%s_%I64d",AccountInfoInteger(ACCOUNT_LOGIN),symbol,(long)bar);
   if(GlobalVariableSet(key,(double)TimeCurrent())==0) return false;
   GlobalVariablesFlush(); return true;
}
void SygnaExecuteMarketOrder(const string symbol,const string side,const double lots,
   const double sl,const double tp,const double riskCap,const int maxSpread,const ulong magic,const datetime bar)
{
   if(!SYGNA_LIVE_EXECUTION_RELEASED)
   { Print("SYGNA EXECUTION LOCK | compile-time release gate CLOSED; no order sent."); return; }
   if(SygnaAttemptExists(symbol,bar))
   { Print("SYGNA EXECUTION | attempt already recorded for this signal candle; no retry."); return; }
   MqlTick q;
   if(!SymbolInfoTick(symbol,q) || q.bid<=0 || q.ask<q.bid || q.time_msc<=0 ||
      (long)TimeCurrent()*1000-q.time_msc>5000)
   { Print("SYGNA EXECUTION | quote invalid or older than 5 seconds; reject."); return; }
   double point=SymbolInfoDouble(symbol,SYMBOL_POINT),tick=SymbolInfoDouble(symbol,SYMBOL_TRADE_TICK_SIZE);
   double vmin=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MIN),vmax=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MAX),step=SymbolInfoDouble(symbol,SYMBOL_VOLUME_STEP);
   if(point<=0 || tick<=0 || step<=0 || lots!=0.01 || lots<vmin || lots>vmax ||
      MathAbs((lots-vmin)/step-MathRound((lots-vmin)/step))>0.000001)
   { Print("SYGNA EXECUTION | fixed volume contract invalid; reject."); return; }
   int spread=(int)MathRound((q.ask-q.bid)/point);
   if(spread<0 || spread>maxSpread)
   { PrintFormat("SYGNA EXECUTION | spread reject %d/%d points",spread,maxSpread); return; }
   if(side!="BUY" && side!="SELL") { Print("SYGNA EXECUTION | invalid direction; reject."); return; }
   ENUM_ORDER_TYPE type=(side=="BUY"?ORDER_TYPE_BUY:ORDER_TYPE_SELL);
   double entry=(side=="BUY"?q.ask:q.bid);
   bool levels=(side=="BUY"?(sl<q.bid && tp>q.ask):(sl>q.ask && tp<q.bid));
   if(!levels) { Print("SYGNA EXECUTION | SL/TP invalid relative to live quote; reject."); return; }
   double minDist=(double)MathMax(SymbolInfoInteger(symbol,SYMBOL_TRADE_STOPS_LEVEL),
      SymbolInfoInteger(symbol,SYMBOL_TRADE_FREEZE_LEVEL))*point;
   if(side=="BUY"?((q.bid-sl)<minDist || (tp-q.ask)<minDist):
                  ((sl-q.ask)<minDist || (q.bid-tp)<minDist))
   { Print("SYGNA EXECUTION | stops/freeze distance check failed; reject."); return; }
   double loss=0,margin=0;
   if(!OrderCalcProfit(type,symbol,lots,entry,sl,loss) || !MathIsValidNumber(loss) || MathAbs(loss)>riskCap)
   { PrintFormat("SYGNA EXECUTION | SL risk calculation failed/over cap: %.4f / %.4f USD",MathAbs(loss),riskCap); return; }
   if(!OrderCalcMargin(type,symbol,lots,entry,margin) || !MathIsValidNumber(margin) ||
      margin>AccountInfoDouble(ACCOUNT_MARGIN_FREE))
   { Print("SYGNA EXECUTION | margin validation failed; reject."); return; }
   long mode=SymbolInfoInteger(symbol,SYMBOL_TRADE_MODE);
   if(mode!=SYMBOL_TRADE_MODE_FULL && !(side=="BUY" && mode==SYMBOL_TRADE_MODE_LONGONLY) &&
      !(side=="SELL" && mode==SYMBOL_TRADE_MODE_SHORTONLY))
   { Print("SYGNA EXECUTION | broker trade mode blocks direction; reject."); return; }
   int symbolPositions=0,sygnaPositions=0,manualPositions=0;
   if(SygnaPositionBlocksEntry(symbol,magic,symbolPositions,sygnaPositions,manualPositions))
   {
      PrintFormat("SYGNA EXECUTION | exposure conflict; reject. symbol_positions=%d sygna_positions=%d manual_or_other=%d account_mode=%s",
         symbolPositions,sygnaPositions,manualPositions,
         AccountInfoInteger(ACCOUNT_MARGIN_MODE)==ACCOUNT_MARGIN_MODE_RETAIL_HEDGING?"HEDGING":"NETTING/OTHER");
      return;
   }
   // Recheck the persisted account-wide daily equity guard at the final execution boundary.
   // This is deliberately after quote/risk/margin/exposure checks and before the attempt marker.
   if(!DailyLossAllowsNewEntry())
   { Print("SYGNA EXECUTION | daily equity guard blocked entry at execution boundary; reject."); return; }
   if(!SygnaSaveAttempt(symbol,bar))
   { Print("SYGNA EXECUTION | cannot persist idempotency marker; reject."); return; }
   CTrade trade;
   trade.SetExpertMagicNumber(magic);
   // Do not send if the broker's symbol filling policy cannot be selected.
   if(!trade.SetTypeFillingBySymbol(symbol))
   {
      PrintFormat("SYGNA EXECUTION | cannot set broker filling policy for %s; reject before order request.",symbol);
      return;
   }
   trade.SetAsyncMode(false);
   bool sent=(side=="BUY"?trade.Buy(lots,symbol,0.0,sl,tp,"SYGNA BTC M15"):
                           trade.Sell(lots,symbol,0.0,sl,tp,"SYGNA BTC M15"));
   uint rc=trade.ResultRetcode();
   PrintFormat("SYGNA ORDER RESULT | sent=%s retcode=%u %s order=%I64u deal=%I64u volume=%.4f price=%.2f",
      sent?"true":"false",rc,trade.ResultRetcodeDescription(),trade.ResultOrder(),trade.ResultDeal(),trade.ResultVolume(),trade.ResultPrice());
   if(!sent || rc!=TRADE_RETCODE_DONE || MathAbs(trade.ResultVolume()-lots)>0.0000001)
   { Print("SYGNA EXECUTION ALERT | fill not fully confirmed; no retry. Reconcile broker history and positions manually."); return; }
   bool verified=false;
   ulong verifiedTicket=0;
   for(int i=0;i<PositionsTotal();i++)
   {
      ulong ticket=PositionGetTicket(i); if(ticket==0) continue;
      if(PositionGetString(POSITION_SYMBOL)==symbol && (ulong)PositionGetInteger(POSITION_MAGIC)==magic)
      {
         verifiedTicket=ticket;
         verified=(MathAbs(PositionGetDouble(POSITION_SL)-sl)<=tick*0.51 &&
                   MathAbs(PositionGetDouble(POSITION_TP)-tp)<=tick*0.51);
         break;
      }
   }
   if(verified)
      Print("SYGNA EXECUTION VERIFIED | broker position and protective SL/TP confirmed.");
   else if(verifiedTicket>0)
   {
      Print("SYGNA CRITICAL ALERT | filled position is missing expected SL/TP; attempting immediate emergency close.");
      bool closeSent=trade.PositionClose(verifiedTicket);
      uint closeCode=trade.ResultRetcode();
      bool stillOpen=PositionSelectByTicket(verifiedTicket);
      if(closeSent && closeCode==TRADE_RETCODE_DONE && !stillOpen)
         Print("SYGNA EMERGENCY CLOSE | unprotected position closed and absence verified.");
      else
         PrintFormat("SYGNA CRITICAL ALERT | emergency close NOT confirmed; ticket=%I64u close_sent=%s retcode=%u %s still_open=%s. Immediate broker-terminal intervention required.",
            verifiedTicket,closeSent?"true":"false",closeCode,trade.ResultRetcodeDescription(),stillOpen?"true":"false");
   }
   else
      Print("SYGNA CRITICAL ALERT | full fill reported but matching position not found; no retry; inspect broker positions/history immediately.");
}

void SygnaEvaluateBTCSignal(const string symbol,const ENUM_TIMEFRAMES tf,const double lots,const double riskPercent,const double riskBalance,const int maxSpreadPoints,const bool liveRequested,const ulong magic)
{
   MqlRates raw[];ArraySetAsSeries(raw,true);
   int n=CopyRates(symbol,tf,1,120,raw);
   if(n<55){Print("SYGNA SIGNAL | insufficient candles ",n);return;}
   MqlRates r[];double c[];ArrayResize(r,n);ArrayResize(c,n);
   for(int i=0;i<n;i++){r[i]=raw[n-1-i];c[i]=r[i].close;}
   double e20=SygnaEMA(c,n,20),e50=SygnaEMA(c,n,50);
   double rsi=SygnaRSI(c,n,14),atr=SygnaATR(r,n,14),last=c[n-1];
   // Keep the dashboard score formula in parity; this is a heuristic score, not win probability.
   double scoreRaw=50.0+MathAbs(e20-e50)/MathMax(atr,1e-9)*12.0+
      ((e20>e50 && last>e20 && rsi<72.0)?rsi-50.0:50.0-rsi)*0.35;
   int setupScore=(int)MathMax(0.0,MathMin(95.0,MathRound(scoreRaw)));
   if(!MathIsValidNumber(atr)||atr<=0.0||!MathIsValidNumber(last)||last<=0.0||
      !MathIsValidNumber(e20)||!MathIsValidNumber(e50)||!MathIsValidNumber(rsi))
   {
      Print("SYGNA SIGNAL | invalid indicator/price data; fail closed.");
      return;
   }
   bool bull=e20>e50&&last>e20,bear=e20<e50&&last<e20;
   string side=bull&&rsi<72.0?"BUY":bear&&rsi>28.0?"SELL":"WAIT";
   int start=MathMax(0,n-60);double lo=DBL_MAX,hi=-DBL_MAX,pl=0.0,ph=0.0;
   for(int i=start;i<n;i++){lo=MathMin(lo,r[i].low);hi=MathMax(hi,r[i].high);}
   for(int i=start+2;i<n-2;i++)
   {
      bool isH=r[i].high>r[i-1].high&&r[i].high>r[i-2].high&&r[i].high>=r[i+1].high&&r[i].high>=r[i+2].high;
      bool isL=r[i].low<r[i-1].low&&r[i].low<r[i-2].low&&r[i].low<=r[i+1].low&&r[i].low<=r[i+2].low;
      if(isL&&r[i].low<=last&&(pl==0.0||r[i].low>pl))pl=r[i].low;
      if(isH&&r[i].high>=last&&(ph==0.0||r[i].high<ph))ph=r[i].high;
   }
   double db=pl>0.0?pl:lo,sb=ph>0.0?ph:hi,w=MathMax(atr*0.3,last*0.0001);
   double dl=db-w*0.35,dh=db+w*0.65,slz=sb-w*0.65,sh=sb+w*0.35;
   double el=last-atr*0.18,eh=last+atr*0.18,stop=last,sgn=0.0;
   if(side=="BUY"){el=MathMax(dl,last-atr*0.35);stop=MathMin(dl,last-atr*1.35);sgn=1.0;}
   if(side=="SELL"){eh=MathMin(sh,last+atr*0.35);stop=MathMax(sh,last+atr*1.35);sgn=-1.0;}
   if(side=="BUY") stop=SygnaNormalizePrice(symbol,stop,false);
   if(side=="SELL") stop=SygnaNormalizePrice(symbol,stop,true);
   double risk=side=="BUY"?MathMax(0.0,eh-stop):side=="SELL"?MathMax(0.0,stop-el):0.0;
   double step=MathMax(atr*1.35,risk/3.0),t1=last+sgn*step,t2=last+sgn*step*2.0,t3=last+sgn*step*3.0;
   if(side=="BUY"){t1=SygnaNormalizePrice(symbol,t1,false);t2=SygnaNormalizePrice(symbol,t2,false);t3=SygnaNormalizePrice(symbol,t3,false);}
   if(side=="SELL"){t1=SygnaNormalizePrice(symbol,t1,true);t2=SygnaNormalizePrice(symbol,t2,true);t3=SygnaNormalizePrice(symbol,t3,true);}
   SygnaDrawLevels(symbol,tf,r,n,side,dl,dh,slz,sh,el,eh,stop,t1,t2,t3);
   int d=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
   PrintFormat("SYGNA M15 SIGNAL | %s | %s | score=%d/100 | sample=120 CLOSED M15 candles | heuristic only; not win probability",TimeToString(r[n-1].time,TIME_DATE|TIME_MINUTES),side,setupScore);
   PrintFormat("SYGNA INDICATORS | EMA20=%.*f EMA50=%.*f RSI14=%.2f ATR14=%.*f",d,e20,d,e50,rsi,d,atr);
   PrintFormat("SYGNA LEVELS | entry=%.*f..%.*f SL=%.*f TP1=%.*f TP2=%.*f TP3=%.*f",d,el,d,eh,d,stop,d,t1,d,t2,d,t3);
   double liveAsk=SymbolInfoDouble(symbol,SYMBOL_ASK);
   double liveBid=SymbolInfoDouble(symbol,SYMBOL_BID);
   double riskBudget=riskBalance*riskPercent/100.0;
   double point=SymbolInfoDouble(symbol,SYMBOL_POINT);
   int spreadPoints=(point>0.0?(int)MathRound((liveAsk-liveBid)/point):0);
   bool spreadOK=(maxSpreadPoints<=0 || spreadPoints<=maxSpreadPoints);
   double estimatedLoss=0.0;
   bool riskCalcOK=false;
   if(side=="BUY" && liveAsk>0.0 && stop<liveAsk)
      riskCalcOK=OrderCalcProfit(ORDER_TYPE_BUY,symbol,lots,liveAsk,stop,estimatedLoss);
   else if(side=="SELL" && liveBid>0.0 && stop>liveBid)
      riskCalcOK=OrderCalcProfit(ORDER_TYPE_SELL,symbol,lots,liveBid,stop,estimatedLoss);
   bool riskWithinBudget=(riskCalcOK && MathIsValidNumber(estimatedLoss) &&
      MathAbs(estimatedLoss)<=riskBudget);
   double requiredMargin=0.0;
   ENUM_ORDER_TYPE orderType=(side=="BUY"?ORDER_TYPE_BUY:ORDER_TYPE_SELL);
   double marginPrice=(side=="BUY"?liveAsk:liveBid);
   bool marginCalcOK=(side!="WAIT" && marginPrice>0.0 &&
      OrderCalcMargin(orderType,symbol,lots,marginPrice,requiredMargin));
   bool marginOK=(marginCalcOK && requiredMargin<=AccountInfoDouble(ACCOUNT_MARGIN_FREE));
   double minLot=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MIN);
   double maxLot=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MAX);
   double lotStep=SymbolInfoDouble(symbol,SYMBOL_VOLUME_STEP);
   bool volumeOK=(lotStep>0.0 && lots>=minLot && lots<=maxLot &&
      MathAbs((lots-minLot)/lotStep-MathRound((lots-minLot)/lotStep))<0.000001);
   long tradeMode=SymbolInfoInteger(symbol,SYMBOL_TRADE_MODE);
   bool tradeModeOK=(tradeMode==SYMBOL_TRADE_MODE_FULL ||
      (side=="BUY" && tradeMode==SYMBOL_TRADE_MODE_LONGONLY) ||
      (side=="SELL" && tradeMode==SYMBOL_TRADE_MODE_SHORTONLY));
   int existingPositions=0,sygnaPositions=0,manualPositions=0;
   bool exposureConflict=SygnaPositionBlocksEntry(symbol,magic,existingPositions,sygnaPositions,manualPositions);
   bool exposureOK=!exposureConflict;
   bool quoteOK=(liveAsk>0.0 && liveBid>0.0 && liveAsk>=liveBid);
   double pointSize=SymbolInfoDouble(symbol,SYMBOL_POINT);
   long stopsLevel=SymbolInfoInteger(symbol,SYMBOL_TRADE_STOPS_LEVEL);
   long freezeLevel=SymbolInfoInteger(symbol,SYMBOL_TRADE_FREEZE_LEVEL);
   double minimumStopPoints=(double)MathMax(stopsLevel,freezeLevel);
   double stopDistancePoints=0.0,targetDistancePoints=0.0;
   bool stopSideOK=false,tpSideOK=false;
   if(side=="BUY" && pointSize>0.0)
   {
      stopDistancePoints=(liveBid-stop)/pointSize;
      stopSideOK=(stop>0.0 && stop<liveBid && stopDistancePoints>=minimumStopPoints);
      targetDistancePoints=(t1-liveAsk)/pointSize;
      tpSideOK=(t1>liveAsk && targetDistancePoints>=minimumStopPoints);
   }
   if(side=="SELL" && pointSize>0.0)
   {
      stopDistancePoints=(stop-liveAsk)/pointSize;
      stopSideOK=(stop>liveAsk && stopDistancePoints>=minimumStopPoints);
      targetDistancePoints=(liveBid-t1)/pointSize;
      tpSideOK=(t1<liveBid && targetDistancePoints>=minimumStopPoints);
   }
   bool stopsOK=(side!="WAIT" && stopSideOK && tpSideOK);
   bool tradeEligible=(side!="WAIT" && spreadOK && riskWithinBudget &&
      marginOK && volumeOK && tradeModeOK && exposureOK && quoteOK && stopsOK);
   if(side=="WAIT")
      Print("SYGNA RISK CHECK | WAIT signal; no trade evaluation.");
   else if(!spreadOK)
      PrintFormat("SYGNA SPREAD GUARD | REJECT | current=%d points max=%d points",spreadPoints,maxSpreadPoints);
   else if(!riskCalcOK)
      Print("SYGNA RISK CHECK | CALCULATION FAILED; trade must be rejected.");
   else
      PrintFormat("SYGNA RISK CHECK | stop_loss_estimate=%.2f USD | budget=%.2f USD | spread=%d/%d points | margin=%.2f | result=%s",
         MathAbs(estimatedLoss),riskBudget,spreadPoints,maxSpreadPoints,requiredMargin,
         riskWithinBudget?"WITHIN BUDGET":"REJECT");
   string liveOrderStatus=(side=="WAIT"?"NOT_APPLICABLE":
      (tradeEligible && liveRequested?"READY":"BLOCKED"));
   PrintFormat("SYGNA PRE-FLIGHT | margin=%s volume=%s trade_mode=%s exposure=%s quote=%s stops=%s SL_points=%.1f TP1_points=%.1f min_stop_points=%.1f open_BTC_positions=%d sygna_positions=%d manual_or_other=%d account_mode=%s",
      side=="WAIT"?"N/A":(marginOK?"PASS":"FAIL"),
      side=="WAIT"?"N/A":(volumeOK?"PASS":"FAIL"),
      side=="WAIT"?"N/A":(tradeModeOK?"PASS":"FAIL"),
      side=="WAIT"?"N/A":(exposureOK?"PASS":"BLOCK"),
      quoteOK?"PASS":"FAIL",
      side=="WAIT"?"N/A":(stopsOK?"PASS":"FAIL"),
      stopDistancePoints,targetDistancePoints,minimumStopPoints,
      existingPositions,sygnaPositions,manualPositions,
      AccountInfoInteger(ACCOUNT_MARGIN_MODE)==ACCOUNT_MARGIN_MODE_RETAIL_HEDGING?"HEDGING":"NETTING/OTHER");
   PrintFormat("SYGNA TRADE ELIGIBILITY | direction=%s | status=%s | live_orders=%s",
      side,side=="WAIT"?"NOT_APPLICABLE":(tradeEligible?"PASS":"BLOCKED"),liveOrderStatus);
   if(tradeEligible && liveRequested)
      SygnaExecuteMarketOrder(symbol,side,lots,stop,t1,riskBudget,maxSpreadPoints,magic,r[n-1].time);
   else if(tradeEligible)
      Print("SYGNA EXECUTION LOCK | runtime live request is disabled; signal only.");
   PrintFormat("SYGNA ZONES | demand=%.2f..%.2f supply=%.2f..%.2f",dl,dh,slz,sh);
}
#endif
