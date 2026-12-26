#ifndef SYGNA_BTC_SIGNAL_MQH
#define SYGNA_BTC_SIGNAL_MQH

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

void SygnaEvaluateBTCSignal(const string symbol,const ENUM_TIMEFRAMES tf,const double lots,const double riskPercent,const double riskBalance,const int maxSpreadPoints)
{
   MqlRates raw[];ArraySetAsSeries(raw,true);
   int n=CopyRates(symbol,tf,1,120,raw);
   if(n<55){Print("SYGNA SIGNAL | insufficient candles ",n);return;}
   MqlRates r[];double c[];ArrayResize(r,n);ArrayResize(c,n);
   for(int i=0;i<n;i++){r[i]=raw[n-1-i];c[i]=r[i].close;}
   double e20=SygnaEMA(c,n,20),e50=SygnaEMA(c,n,50);
   double rsi=SygnaRSI(c,n,14),atr=SygnaATR(r,n,14),last=c[n-1];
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
   int d=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
   PrintFormat("SYGNA M15 SIGNAL | %s | %s | heuristic score only; not win probability",TimeToString(r[n-1].time,TIME_DATE|TIME_MINUTES),side);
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
   int existingPositions=0;
   for(int p=0;p<PositionsTotal();p++)
   {
      ulong ticket=PositionGetTicket(p);
      if(ticket==0) continue;
      if(PositionGetString(POSITION_SYMBOL)==symbol) existingPositions++;
   }
   bool exposureOK=(existingPositions==0);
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
   PrintFormat("SYGNA PRE-FLIGHT | margin=%s volume=%s trade_mode=%s exposure=%s quote=%s stops=%s SL_points=%.1f TP1_points=%.1f min_stop_points=%.1f open_BTC_positions=%d",
      marginOK?"PASS":"FAIL",volumeOK?"PASS":"FAIL",tradeModeOK?"PASS":"FAIL",
      exposureOK?"PASS":"BLOCK",quoteOK?"PASS":"FAIL",stopsOK?"PASS":"FAIL",stopDistancePoints,targetDistancePoints,minimumStopPoints,existingPositions);
   PrintFormat("SYGNA TRADE ELIGIBILITY | direction=%s | status=%s | live_orders=DISABLED",
      side,tradeEligible?"PASS":"BLOCKED");
   PrintFormat("SYGNA ZONES | demand=%.2f..%.2f supply=%.2f..%.2f | LIVE ORDERS LOCKED",dl,dh,slz,sh);
}
#endif
