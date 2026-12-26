#property strict
#property version   "1.00"
#property description "SYGNA XAUUSD closed-candle bridge. Sends data only; never places trades."

input string SygnaEndpoint = "https://YOUR-WORKER.workers.dev/api/mt5/candles";
input string SygnaToken = "SET_YOUR_WORKER_SECRET";
input ENUM_TIMEFRAMES SygnaTimeframe = PERIOD_M15;
input int SendEverySeconds = 30;

datetime lastSentBar = 0;

int OnInit() {
   EventSetTimer(MathMax(10, SendEverySeconds));
   Print("SYGNA Gold bridge started. Add the Worker host to MT5 WebRequest allow-list.");
   return INIT_SUCCEEDED;
}
void OnDeinit(const int reason) { EventKillTimer(); }
void OnTimer() {
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   if(CopyRates(_Symbol, SygnaTimeframe, 1, 1, rates) != 1) return;
   MqlRates bar = rates[0];
   if(bar.time <= lastSentBar) return;
   string tf = "M15";
   if(SygnaTimeframe == PERIOD_H1) tf = "H1";
   else if(SygnaTimeframe == PERIOD_H4) tf = "H4";
   else if(SygnaTimeframe == PERIOD_D1) tf = "D1";
   string body = StringFormat("{\"symbol\":\"XAUUSD\",\"timeframe\":\"%s\",\"time\":%I64d,\"open\":%.8f,\"high\":%.8f,\"low\":%.8f,\"close\":%.8f,\"volume\":%I64d}",
      tf, (long)bar.time, bar.open, bar.high, bar.low, bar.close, (long)bar.tick_volume);
   char data[], result[];
   StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(data, ArraySize(data)-1);
   string headers = "Content-Type: application/json\r\nx-sygna-token: " + SygnaToken + "\r\n";
   string responseHeaders;
   ResetLastError();
   int status = WebRequest("POST", SygnaEndpoint, headers, 10000, data, result, responseHeaders);
   if(status == 202) {
      lastSentBar = bar.time;
      Print("SYGNA: XAUUSD candle accepted: ", TimeToString(bar.time));
   } else {
      Print("SYGNA bridge error. HTTP=", status, " MT5 error=", GetLastError(), " response=", CharArrayToString(result));
   }
}
