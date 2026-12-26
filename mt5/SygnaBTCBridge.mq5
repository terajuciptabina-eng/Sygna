#property strict
#property version "1.20"
#property description "SYGNA JustMarkets BTCUSD.s M15 candle bridge. Data only."
input string SygnaEndpoint="https://sygna-mt5-bridge.terajuciptabina.workers.dev/api/mt5/candles";
input string SygnaToken="SET_YOUR_WORKER_SECRET";
input string SygnaSymbol="BTCUSD.s";
input ENUM_TIMEFRAMES SygnaTimeframe=PERIOD_M15;
input int SendEverySeconds=15;
input int InitialHistoryCandles=120;
datetime lastSentBar=0;
string ActiveSymbol(){return SygnaSymbol;}
string Tf(){if(SygnaTimeframe==PERIOD_M15)return "M15";if(SygnaTimeframe==PERIOD_H1)return "H1";if(SygnaTimeframe==PERIOD_H4)return "H4";if(SygnaTimeframe==PERIOD_D1)return "D1";return "";}
string CandleJson(MqlRates &b){return StringFormat("{\"symbol\":\"%s\",\"timeframe\":\"%s\",\"time\":%I64d,\"open\":%.8f,\"high\":%.8f,\"low\":%.8f,\"close\":%.8f,\"volume\":%I64d}",ActiveSymbol(),Tf(),(long)b.time,b.open,b.high,b.low,b.close,(long)b.tick_volume);}
bool PostPayload(string body,string label){
 char data[],result[];StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);ArrayResize(data,ArraySize(data)-1);
 string headers="Content-Type: application/json\r\nx-sygna-token: "+SygnaToken+"\r\n";string responseHeaders;ResetLastError();
 int status=WebRequest("POST",SygnaEndpoint,headers,20000,data,result,responseHeaders);
 if(status==202){Print("SYGNA accepted ",label," response=",CharArrayToString(result));return true;}
 Print("SYGNA HTTP=",status," MT5 error=",GetLastError()," response=",CharArrayToString(result));return false;
}
int OnInit(){
 if(AccountInfoString(ACCOUNT_SERVER)!="JustMarkets-Live6"||AccountInfoString(ACCOUNT_CURRENCY)!="USD"){Print("SYGNA bridge blocked: requires JustMarkets-Live6 USD account.");return INIT_FAILED;}
 string s=ActiveSymbol();
 if(s!="BTCUSD.s"||SygnaTimeframe!=PERIOD_M15||Tf()!="M15"){Print("SYGNA unsupported symbol/timeframe: ",s," ",Tf());return INIT_PARAMETERS_INCORRECT;}
 if(SygnaToken==""||SygnaToken=="SET_YOUR_WORKER_SECRET"){Print("SYGNA bridge blocked: configure the Worker ingest token in EA inputs.");return INIT_PARAMETERS_INCORRECT;}
 if(!SymbolSelect(s,true))return INIT_FAILED;
 EventSetTimer(MathMax(10,SendEverySeconds));Print("SYGNA MT5 data bridge: ",s," ",Tf(),"; no orders.");return INIT_SUCCEEDED;
}
void OnDeinit(const int reason){EventKillTimer();}
void OnTimer(){
 MqlRates r[];ArraySetAsSeries(r,true);
 if(lastSentBar==0){
  int wanted=MathMax(60,MathMin(InitialHistoryCandles,200));
  int copied=CopyRates(ActiveSymbol(),SygnaTimeframe,1,wanted,r);
  if(copied<55){Print("SYGNA waiting for history: ",copied," candles; need at least 55.");return;}
  string body="[";
  for(int i=copied-1;i>=0;i--){if(i<copied-1)body+=",";body+=CandleJson(r[i]);}
  body+="]";
  if(PostPayload(body,StringFormat("%s history batch (%d candles)",ActiveSymbol(),copied)))lastSentBar=r[0].time;
  return;
 }
 if(CopyRates(ActiveSymbol(),SygnaTimeframe,1,1,r)!=1)return;
 MqlRates b=r[0];if(b.time<=lastSentBar)return;
 if(PostPayload(CandleJson(b),StringFormat("%s candle %s",ActiveSymbol(),TimeToString(b.time))))lastSentBar=b.time;
}