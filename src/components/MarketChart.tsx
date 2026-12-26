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
    const data: CandlestickData<Time>[] = candles.map(c => ({ time: c.time as Time, open: c.open, high: c.high, low: c.low, close: c.close }));
    candleRef.current.setData(data);
    priceLinesRef.current.forEach(line => candleRef.current?.removePriceLine(line));
    priceLinesRef.current = [];
    if (signal && signal.direction !== "WAIT" && forecastRef.current) {
      const last = candles[candles.length - 1];
      const step = ({ "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 } as Record<string, number>)[interval] ?? 900;
      const direction = signal.direction === "BUY" ? 1 : signal.direction === "SELL" ? -1 : 0;
      const points: LineData<Time>[] = [
        { time: (last.time + step) as Time, value: last.close },
        { time: (last.time + step * 2) as Time, value: last.close + direction * Math.abs(last.close - signal.stopLoss) * .35 },
        { time: (last.time + step * 3) as Time, value: last.close + direction * Math.abs(last.close - signal.stopLoss) * .65 },
        { time: (last.time + step * 4) as Time, value: signal.targets[0] }
      ];
      forecastRef.current.setData(points);
      if (signal.direction !== "WAIT") {
        priceLinesRef.current.push(candleRef.current.createPriceLine({ price: signal.entryLow, color: "#b59cff", lineStyle: LineStyle.Dotted, title: "ENTRY LOW" }));
        priceLinesRef.current.push(candleRef.current.createPriceLine({ price: signal.entryHigh, color: "#b59cff", lineStyle: LineStyle.Dotted, title: "ENTRY HIGH" }));
        priceLinesRef.current.push(candleRef.current.createPriceLine({ price: signal.stopLoss, color: "#f16d79", lineStyle: LineStyle.Dashed, title: "STOP" }));
        signal.targets.forEach((price, i) => { if (candleRef.current) priceLinesRef.current.push(candleRef.current.createPriceLine({ price, color: "#2dd4a7", lineStyle: LineStyle.Dashed, title: `TP${i + 1}` })); });
      }
    } else forecastRef.current?.setData([]);
    chartRef.current?.timeScale().fitContent();
  }, [candles, signal, market, interval]);
  return <div className="chart-host" ref={host} aria-label={`${market} candlestick chart with illustrative scenario projection`} />;
}