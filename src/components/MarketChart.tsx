import { useEffect, useRef } from "react";
import { createChart, ColorType, CrosshairMode, LineStyle, type IChartApi, type ISeriesApi, type CandlestickData, type LineData, type Time } from "lightweight-charts";
import type { Candle, Signal } from "../types";
type Props = { candles: Candle[]; signal: Signal | null; market: string; interval: string };
export default function MarketChart({ candles, signal, market, interval }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const forecastRef = useRef<ISeriesApi<"Line"> | null>(null);
  const priceLinesRef = useRef<ReturnType<ISeriesApi<"Candlestick">["createPriceLine"]>[]>([]);
  const initialFitDone = useRef(false);
  const viewKeyRef = useRef<string>("");
  useEffect(() => {
    if (!host.current) return;
    const chart = createChart(host.current, { width: host.current.clientWidth, height: 360,
      layout: { background: { type: ColorType.Solid, color: "#0d1421" }, textColor: "#91a0b7", fontFamily: "Inter, sans-serif" },
      grid: { vertLines: { color: "#182335" }, horzLines: { color: "#182335" } },
      crosshair: { mode: CrosshairMode.Normal }, rightPriceScale: { borderColor: "#263449" },
      timeScale: { borderColor: "#263449", timeVisible: true, secondsVisible: false } });
    const cs = chart.addCandlestickSeries({ upColor: "#2dd4a7", downColor: "#f16d79", borderUpColor: "#2dd4a7", borderDownColor: "#f16d79", wickUpColor: "#2dd4a7", wickDownColor: "#f16d79" });
    const fs = chart.addLineSeries({ color: "#b59cff", lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    chartRef.current = chart; candleRef.current = cs; forecastRef.current = fs;
    const resize = () => chart.applyOptions({ width: host.current?.clientWidth ?? 600 });
    const observer = new ResizeObserver(resize); observer.observe(host.current);
    return () => { observer.disconnect(); chart.remove(); chartRef.current = null; candleRef.current = null; forecastRef.current = null; };
  }, []);
  useEffect(() => {
    if (!candleRef.current || !candles.length) return;
    const chart = chartRef.current;
    const timeScale = chart?.timeScale();
    const nextViewKey = `${market}:${interval}`;
    const viewChanged = viewKeyRef.current !== nextViewKey;
    const savedRange = !viewChanged && initialFitDone.current
      ? timeScale?.getVisibleLogicalRange() ?? null
      : null;
    const data: CandlestickData<Time>[] = candles.map(c => ({ time: c.time as Time, open: c.open, high: c.high, low: c.low, close: c.close }));
    candleRef.current.setData(data);
    priceLinesRef.current.forEach(line => candleRef.current?.removePriceLine(line));
    priceLinesRef.current = [];
    if (signal) {
      const last = candles[candles.length - 1];
      if (signal.direction !== "WAIT" && forecastRef.current) {
        const step = ({ "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 } as Record<string, number>)[interval] ?? 900;
        const direction = signal.direction === "BUY" ? 1 : -1;
        const points: LineData<Time>[] = [
          { time: (last.time + step) as Time, value: last.close },
          { time: (last.time + step * 2) as Time, value: last.close + direction * Math.abs(last.close - signal.stopLoss) * .35 },
          { time: (last.time + step * 3) as Time, value: last.close + direction * Math.abs(last.close - signal.stopLoss) * .65 },
          { time: (last.time + step * 4) as Time, value: signal.targets[0] }
        ];
        forecastRef.current.setData(points);
      } else forecastRef.current?.setData([]);
      const line=(price:number,color:string,title:string,style:LineStyle)=>priceLinesRef.current.push(candleRef.current!.createPriceLine({price,color,lineStyle:style,title}));
      if(signal.demandZone){line(signal.demandZone.low,"#2dd4a7","DEMAND LOW",LineStyle.Dotted);line(signal.demandZone.high,"#2dd4a7","DEMAND HIGH",LineStyle.Dotted);}
      if(signal.supplyZone){line(signal.supplyZone.low,"#f1b85b","SUPPLY LOW",LineStyle.Dotted);line(signal.supplyZone.high,"#f1b85b","SUPPLY HIGH",LineStyle.Dotted);}
      if(signal.support!==null)line(signal.support,"#2dd4a7","SUPPORT",LineStyle.Dashed);
      if(signal.resistance!==null)line(signal.resistance,"#f1b85b","RESISTANCE",LineStyle.Dashed);
      if(signal.direction!=="WAIT"){
        line(signal.entryLow,"#b59cff","ENTRY LOW",LineStyle.Dotted);
        line(signal.entryHigh,"#b59cff","ENTRY HIGH",LineStyle.Dotted);
        line(signal.stopLoss,"#f16d79","STOP LOSS",LineStyle.Dashed);
        signal.targets.forEach((price,i)=>line(price,"#2dd4a7",`TP${i+1}`,LineStyle.Dashed));
      }
    } else forecastRef.current?.setData([]);
    if (timeScale) {
      if (!initialFitDone.current || viewChanged) {
        timeScale.fitContent();
        initialFitDone.current = true;
        viewKeyRef.current = nextViewKey;
      } else if (savedRange) {
        // Data refreshes must not override the user's zoom or horizontal scroll.
        timeScale.setVisibleLogicalRange(savedRange);
      }
    }
  }, [candles, signal, market, interval]);
  return <div className="chart-host" ref={host} aria-label={`${market} candlestick chart with demand, supply, entry, stop-loss and take-profit levels`} />;
}