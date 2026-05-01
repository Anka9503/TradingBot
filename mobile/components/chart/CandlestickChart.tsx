import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Rect, Line, Text as SvgText, Path } from 'react-native-svg';
import { Colors } from '../../constants/colors';
import type { Candle } from '../../types/api';

interface CandlestickChartProps {
  candles: Candle[];
  width: number;
  height: number;
}

export function CandlestickChart({ candles, width, height }: CandlestickChartProps) {
  const chartData = useMemo(() => {
    if (!candles || candles.length === 0 || width <= 0 || height <= 0) return null;

    const displayCandles = candles.slice(-40);
    const padding = { top: 15, bottom: 25, left: 10, right: 55 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    if (chartW <= 0 || chartH <= 0) return null;

    const highs = displayCandles.map((c) => c.high);
    const lows = displayCandles.map((c) => c.low);
    const maxPrice = Math.max(...highs);
    const minPrice = Math.min(...lows);
    const priceRange = maxPrice - minPrice || 1;

    const candleW = Math.max(2, (chartW / displayCandles.length) * 0.6);
    const gap = chartW / displayCandles.length;

    const toY = (price: number) =>
      padding.top + chartH - ((price - minPrice) / priceRange) * chartH;
    const toX = (i: number) => padding.left + gap * i + gap / 2;

    // Grid lines
    const gridLines: { y: number; label: string }[] = [];
    for (let i = 0; i <= 4; i++) {
      const price = minPrice + (priceRange * i) / 4;
      gridLines.push({ y: toY(price), label: price.toFixed(2) });
    }

    // Candle elements
    const candleElements = displayCandles.map((c, i) => {
      const x = toX(i);
      const isBull = c.close >= c.open;
      const bodyTop = toY(Math.max(c.open, c.close));
      const bodyBottom = toY(Math.min(c.open, c.close));
      const bodyHeight = Math.max(1, bodyBottom - bodyTop);
      const wickTop = toY(c.high);
      const wickBottom = toY(c.low);
      const color = isBull ? Colors.buyColor : Colors.sellColor;

      return { x, bodyTop, bodyHeight, wickTop, wickBottom, color, candleW };
    });

    // EMA 20 line
    let emaPath = '';
    if (displayCandles.length >= 20) {
      const closes = displayCandles.map((c) => c.close);
      const k = 2 / 21;
      const ema: number[] = [closes[0]];
      for (let i = 1; i < closes.length; i++) {
        ema.push(closes[i] * k + ema[i - 1] * (1 - k));
      }
      emaPath = ema
        .map((val, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(val).toFixed(1)}`)
        .join(' ');
    }

    // Current price line
    const lastClose = displayCandles[displayCandles.length - 1].close;
    const priceLineY = toY(lastClose);

    return {
      candleElements,
      gridLines,
      emaPath,
      priceLineY,
      lastClose,
      padding,
    };
  }, [candles, width, height]);

  if (!chartData) {
    return <View style={[styles.container, { width, height }]} />;
  }

  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height}>
        {/* Grid lines */}
        {chartData.gridLines.map((g, i) => (
          <React.Fragment key={i}>
            <Line
              x1={chartData.padding.left}
              y1={g.y}
              x2={width - chartData.padding.right}
              y2={g.y}
              stroke="rgba(255,255,255,0.05)"
              strokeWidth={1}
            />
            <SvgText
              x={width - 5}
              y={g.y + 4}
              fontSize={9}
              fill={Colors.textMuted}
              textAnchor="end"
              fontFamily="monospace"
            >
              {g.label}
            </SvgText>
          </React.Fragment>
        ))}

        {/* EMA line */}
        {chartData.emaPath ? (
          <Path
            d={chartData.emaPath}
            stroke={Colors.primary}
            strokeWidth={1.5}
            strokeOpacity={0.5}
            fill="none"
          />
        ) : null}

        {/* Candlesticks */}
        {chartData.candleElements.map((c, i) => (
          <React.Fragment key={i}>
            <Line
              x1={c.x}
              y1={c.wickTop}
              x2={c.x}
              y2={c.wickBottom}
              stroke={c.color}
              strokeWidth={1}
            />
            <Rect
              x={c.x - c.candleW / 2}
              y={c.bodyTop}
              width={c.candleW}
              height={c.bodyHeight}
              fill={c.color}
            />
          </React.Fragment>
        ))}

        {/* Current price line */}
        <Line
          x1={chartData.padding.left}
          y1={chartData.priceLineY}
          x2={width - chartData.padding.right}
          y2={chartData.priceLineY}
          stroke={Colors.primary}
          strokeWidth={1}
          strokeDasharray="4 4"
          strokeOpacity={0.7}
        />

        {/* Price tag */}
        <Rect
          x={width - chartData.padding.right + 2}
          y={chartData.priceLineY - 10}
          width={50}
          height={20}
          rx={4}
          fill={Colors.primary}
        />
        <SvgText
          x={width - chartData.padding.right + 27}
          y={chartData.priceLineY + 4}
          fontSize={10}
          fill="#fff"
          textAnchor="middle"
          fontFamily="monospace"
          fontWeight="bold"
        >
          {chartData.lastClose.toFixed(2)}
        </SvgText>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
  },
});
