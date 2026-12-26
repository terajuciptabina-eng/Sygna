#property strict
#property version "1.10"
#property description "SYGNA JustMarkets MT5 candle bridge for BTCUSD.s and XAUUSD.s. Data only."
input string SygnaEndpoint="https://sygna-mt5-bridge.terajuciptabina.workers.dev/api/mt5/candles";
input string SygnaToken="SET_YOUR_WORKER_SECRET";
input string SygnaSymbol=""; // blank uses chart symbol
input ENUM_TIMEFRAMES SygnaTimeframe=PERIOD_M15;
input int SendEverySeconds=15;
datetime lastSentBar=0;
string ActiveSymbol(){return SygnaSymbol==""?_Symbol:SygnaSymbol;}
string Tf(){if(SygnaTimeframe==PERIOD_M15)return "M15";if(SygnaTimeframe==PERIOD_H1)return "H1";if(SygnaTimeframe==PERIOD_H4)return "H4";if(SygnaTimeframe==PERIOD_D1)return "D1";return "";}
int OnInit(){
 string s=ActiveSymbol();
 if((s!="BTCUSD.s"&&s!="XAUUSD.s")||Tf()==""){Print("SYGNA unsupported symbol/timeframe: ",s," ",Tf());return INIT_PARAMETERS_INCORRECT;}
 if(!SymbolSelect(s,true))return INIT_FAILED;
 EventSetTimer(MathMax(10,SendEverySeconds));Print("SYGNA MT5 data bridge: ",s," ",Tf(),"; no orders.");return INIT_SUCCEEDED;
}
void OnDeinit(const int reason){EventKillTimer();}
void OnTimer(){
 MqlRates r[];ArraySetAsSeries(r,true);
 if(CopyRates(ActiveSymbol(),SygnaTimeframe,1,1,r)!=1)return;
 MqlRates b=r[0];if(b.time<=lastSentBar)return;
 string body=StringFormat("{\"symbol\":\"%s\",\"timeframe\":\"%s\",\"time\":%I64d,\"open\":%.8f,\"high\":%.8f,\"low\":%.8f,\"close\":%.8f,\"volume\":%I64d}",ActiveSymbol(),Tf(),(long)b.time,b.open,b.high,b.low,b.close,(long)b.tick_volume);
 char data[],result[];StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);ArrayResize(data,ArraySize(data)-1);
 string headers="Content-Type: application/json\r\nx-sygna-token: "+SygnaToken+"\r\n";string responseHeaders;ResetLastError();
 int status=WebRequest("POST",SygnaEndpoint,headers,10000,data,result,responseHeaders);
 if(status==202){lastSentBar=b.time;Print("SYGNA accepted ",ActiveSymbol()," candle ",TimeToString(b.time));}
 else Print("SYGNA HTTP=",status," MT5 error=",GetLastError()," response=",CharArrayToString(result));
}
