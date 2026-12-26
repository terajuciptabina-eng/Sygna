interface Env { DB:D1Database; MT5_INGEST_TOKEN:string; ALLOWED_ORIGIN?:string }
type Candle={symbol:string;timeframe:string;time:number;open:number;high:number;low:number;close:number;volume?:number};
const SYMBOLS=new Set(["BTCUSD.s","XAUUSD.s"]);
const TFS:Record<string,string>={"15m":"M15","1h":"H1","4h":"H4","1d":"D1","M15":"M15","H1":"H1","H4":"H4","D1":"D1"};
const allowedOrigins=new Set(["https://sygna.hellogomogie.com","https://sygna.pages.dev"]);
const corsOrigin=(requestOrigin:string|null)=>requestOrigin&&allowedOrigins.has(requestOrigin)?requestOrigin:"https://sygna.hellogomogie.com";
const json=(data:unknown,status=200,origin="https://sygna.hellogomogie.com")=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":origin,"vary":"Origin","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,x-sygna-token","cache-control":"no-store"}});
const validCandle=(b:Candle)=>!!b&&SYMBOLS.has(b.symbol)&&["M15","H1","H4","D1"].includes(b.timeframe)&&Number.isInteger(b.time)&&[b.open,b.high,b.low,b.close,b.volume??0].every(Number.isFinite)&&b.open>0&&b.close>0&&b.high>=Math.max(b.open,b.close,b.low)&&b.low<=Math.min(b.open,b.close,b.high);
export default {async fetch(req:Request,env:Env):Promise<Response>{
 const origin=corsOrigin(req.headers.get("Origin"));if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":origin,"vary":"Origin","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,x-sygna-token"}});
 const u=new URL(req.url);
 if(u.pathname==="/health"&&req.method==="GET"){
  const q=await env.DB.prepare("SELECT symbol, timeframe, COUNT(*) AS count, MAX(candle_time) AS latest FROM market_candles GROUP BY symbol,timeframe").all();
  return json({service:"sygna-mt5-bridge",status:"ok",source:"MT5",symbols:[...SYMBOLS],database:q.results||[]},200,origin);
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
  const candles=(q.results||[]).reverse(),newest=candles.length?Number(candles[candles.length-1].time):0,maxAge=({M15:1800,H1:7200,H4:18000,D1:172800} as Record<string,number>)[tf];
  return json({symbol,timeframe:tf,candles,stale:!newest||Date.now()/1000-newest>maxAge},200,origin);
 }
 return json({error:"not_found"},404,origin);
}};