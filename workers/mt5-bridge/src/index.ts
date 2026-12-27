interface Env { DB:D1Database; MT5_INGEST_TOKEN:string; ALLOWED_ORIGIN?:string }
type Candle={symbol:string;timeframe:string;time:number;open:number;high:number;low:number;close:number;volume?:number};
type LiveBar={symbol:string;timeframe:string;time:number;open:number;high:number;low:number;close:number;volume?:number;bid:number;ask:number;tick_time:number};
const validLiveBar=(b:LiveBar)=>!!b&&SYMBOLS.has(b.symbol)&&b.timeframe==="M15"&&Number.isInteger(b.time)&&Number.isInteger(b.tick_time)&&[b.open,b.high,b.low,b.close,b.bid,b.ask,b.volume??0].every(Number.isFinite)&&b.open>0&&b.close>0&&b.bid>0&&b.ask>=b.bid&&b.high>=Math.max(b.open,b.close,b.low)&&b.low<=Math.min(b.open,b.close,b.high);
const SYMBOLS=new Set(["BTCUSD.s"]);
const TFS:Record<string,string>={"15m":"M15","M15":"M15"};
const allowedOrigins=new Set(["https://sygna.hellogomogie.com","https://sygna.pages.dev"]);
const corsOrigin=(requestOrigin:string|null)=>requestOrigin&&allowedOrigins.has(requestOrigin)?requestOrigin:"https://sygna.hellogomogie.com";
const json=(data:unknown,status=200,origin="https://sygna.hellogomogie.com")=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":origin,"vary":"Origin","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,x-sygna-token","cache-control":"no-store"}});
const validCandle=(b:Candle)=>!!b&&SYMBOLS.has(b.symbol)&&["M15"].includes(b.timeframe)&&Number.isInteger(b.time)&&[b.open,b.high,b.low,b.close,b.volume??0].every(Number.isFinite)&&b.open>0&&b.close>0&&b.high>=Math.max(b.open,b.close,b.low)&&b.low<=Math.min(b.open,b.close,b.high);
export default {async fetch(req:Request,env:Env):Promise<Response>{
 const origin=corsOrigin(req.headers.get("Origin"));if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":origin,"vary":"Origin","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,x-sygna-token"}});
 const u=new URL(req.url);
 if(u.pathname==="/health"&&req.method==="GET"){
  const q=await env.DB.prepare("SELECT symbol, timeframe, COUNT(*) AS count, MAX(candle_time) AS latest FROM market_candles GROUP BY symbol,timeframe").all();
  const live=await env.DB.prepare("SELECT symbol,timeframe,bid,ask,tick_time,received_at FROM market_live WHERE symbol='BTCUSD.s' AND timeframe='M15'").first() as Record<string,number>|null;
  const now=Date.now();
  const liveAgeSeconds=live?Math.round((now-Number(live.received_at))/1000*10)/10:null;
  const liveFresh=!!live&&liveAgeSeconds!==null&&liveAgeSeconds>=0&&liveAgeSeconds<=5;
  return json({service:"sygna-mt5-bridge",status:"ok",source:"MT5",symbols:[...SYMBOLS],database:q.results||[],feed:{status:!live?"NO_LIVE_QUOTE":liveFresh?"LIVE":"STALE",symbol:live?.symbol??null,timeframe:live?.timeframe??null,bid:live?.bid??null,ask:live?.ask??null,brokerTickTime:live?.tick_time??null,receivedAt:live?.received_at??null,ageSeconds:liveAgeSeconds}},200,origin);
 }
 if(u.pathname==="/api/mt5/live"&&req.method==="POST"){
  if(!env.MT5_INGEST_TOKEN||req.headers.get("x-sygna-token")!==env.MT5_INGEST_TOKEN)return json({error:"unauthorized"},401,origin);
  let bar:LiveBar;try{bar=await req.json() as LiveBar}catch{return json({error:"invalid_json"},400,origin)}
  if(!validLiveBar(bar))return json({error:"invalid_live_bar"},422,origin);
  await env.DB.prepare("INSERT INTO market_live (symbol,timeframe,bar_time,open,high,low,close,volume,bid,ask,tick_time,received_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(symbol,timeframe) DO UPDATE SET bar_time=excluded.bar_time,open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume,bid=excluded.bid,ask=excluded.ask,tick_time=excluded.tick_time,received_at=CASE WHEN excluded.tick_time>market_live.tick_time OR excluded.bid!=market_live.bid OR excluded.ask!=market_live.ask THEN excluded.received_at ELSE market_live.received_at END")
   .bind(bar.symbol,bar.timeframe,bar.time,bar.open,bar.high,bar.low,bar.close,bar.volume??0,bar.bid,bar.ask,bar.tick_time,Date.now()).run();
  return json({accepted:true,symbol:bar.symbol,timeframe:bar.timeframe,bar_time:bar.time,tick_time:bar.tick_time},202,origin);
 }
 if(u.pathname==="/api/mt5/candles"&&req.method==="POST"){
  if(!env.MT5_INGEST_TOKEN||req.headers.get("x-sygna-token")!==env.MT5_INGEST_TOKEN)return json({error:"unauthorized"},401,origin);
  let raw:unknown;try{raw=await req.json()}catch{return json({error:"invalid_json"},400,origin)}
  const batch=Array.isArray(raw)?raw:[raw];
  if(batch.length<1||batch.length>200||!batch.every(validCandle))return json({error:"invalid_candle_or_batch",maxBatch:200},422,origin);
  const statements=batch.map((item:Candle)=>env.DB.prepare("INSERT INTO market_candles (symbol,timeframe,candle_time,open,high,low,close,volume,source,received_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(symbol,timeframe,candle_time) DO UPDATE SET open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume,received_at=excluded.received_at").bind(item.symbol,item.timeframe,item.time,item.open,item.high,item.low,item.close,item.volume??0,"mt5",Date.now()));
  await env.DB.batch(statements);
  const last=batch[batch.length-1] as Candle;
  return json({accepted:true,count:batch.length,symbol:last.symbol,timeframe:last.timeframe,latest:last.time},202,origin);
 }
 if(u.pathname==="/api/market/candles"&&req.method==="GET"){
  const symbol=u.searchParams.get("symbol")||"",tf=TFS[u.searchParams.get("interval")||"15m"],n=Number(u.searchParams.get("limit")||300),limit=Number.isFinite(n)?Math.min(500,Math.max(1,Math.floor(n))):300;
  if(!SYMBOLS.has(symbol)||!tf)return json({error:"unsupported_symbol_or_timeframe"},400,origin);
  const q=await env.DB.prepare("SELECT candle_time AS time,open,high,low,close,volume FROM market_candles WHERE symbol=? AND timeframe=? ORDER BY candle_time DESC LIMIT ?").bind(symbol,tf,limit).all();
  const candles=(q.results||[]).reverse(),newest=candles.length?Number(candles[candles.length-1].time):0,maxAge=1800;
  const live=await env.DB.prepare("SELECT bar_time AS time,open,high,low,close,volume,bid,ask,tick_time,received_at FROM market_live WHERE symbol=? AND timeframe=?").bind(symbol,tf).first();
  const liveRow=live as (Record<string,number>|null);
  const nowMs=Date.now();
  const liveAgeSeconds=liveRow?(nowMs-Number(liveRow.received_at))/1000:null;
  const candleAgeSeconds=newest?nowMs/1000-newest:null;
  const brokerClockOffsetSeconds=liveRow?Number(liveRow.tick_time)-Number(liveRow.received_at)/1000:null;
  const liveStatusReason=!liveRow?"NO_LIVE_QUOTE":liveAgeSeconds===null||!Number.isFinite(liveAgeSeconds)||liveAgeSeconds<0?"INVALID_RECEIVE_TIME":liveAgeSeconds>5?"QUOTE_NOT_CHANGING":"LIVE";
  const liveStale=liveStatusReason!=="LIVE";
  return json({symbol,timeframe:tf,candles,liveCandle:liveRow&&!liveStale?{time:Number(liveRow.time),open:Number(liveRow.open),high:Number(liveRow.high),low:Number(liveRow.low),close:Number(liveRow.close),volume:Number(liveRow.volume)}:null,livePrice:liveRow&&!liveStale?{bid:Number(liveRow.bid),ask:Number(liveRow.ask),time:Number(liveRow.tick_time)}:null,liveAgeSeconds,liveReceivedAt:liveRow?Number(liveRow.received_at):null,brokerClockOffsetSeconds,liveStatusReason,candleAgeSeconds,liveStale,stale:!newest||candleAgeSeconds===null||candleAgeSeconds>maxAge},200,origin);
 }
 return json({error:"not_found"},404,origin);
}};