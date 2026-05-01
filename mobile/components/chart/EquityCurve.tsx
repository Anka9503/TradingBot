import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Path,
  Line,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
  Rect,
  ClipPath,
} from 'react-native-svg';
import { Colors } from '../../constants/colors';

interface EquityDataPoint {
  date: string;
  value: number;
}

interface EquityCurveProps {
  data: EquityDataPoint[];
  width: number;
  height?: number;
  color?: string;
  showGradient?: boolean;
}

function formatValue(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(abs < 10 ? 2 : 0);
}

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

export function EquityCurve({
  data,
  width,
  height = 200,
  color,
  showGradient = true,
}: EquityCurveProps) {
  const chartData = useMemo(() => {
    if (!data || data.length === 0 || width <= 0 || height <= 0) return null;

    const padding = { top: 15, bottom: 30, left: 50, right: 15 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    if (chartW <= 0 || chartH <= 0) return null;

    const values = data.map((d) => d.value);
    const maxVal = Math.max(...values);
    const minVal = Math.min(...values);
    const range = maxVal - minVal || 1;
    // Add 5% padding to vertical range
    const paddedMin = minVal - range * 0.05;
    const paddedMax = maxVal + range * 0.05;
    const paddedRange = paddedMax - paddedMin;

    const lastValue = values[values.length - 1];
    const firstValue = values[0];
    const isProfit = lastValue >= firstValue;
    const lineColor = color ?? (isProfit ? Colors.success : Colors.danger);

    const toX = (i: number) =>
      padding.left +
      (data.length === 1 ? chartW / 2 : (i / (data.length - 1)) * chartW);
    const toY = (val: number) =>
      padding.top + chartH - ((val - paddedMin) / paddedRange) * chartH;

    // Build smooth line path using Catmull-Rom to Bezier conversion
    const points = data.map((d, i) => ({ x: toX(i), y: toY(d.value) }));

    let linePath = '';
    if (points.length === 1) {
      // Single point: draw a small horizontal line
      linePath = `M${points[0].x - 5},${points[0].y} L${points[0].x + 5},${points[0].y}`;
    } else if (points.length === 2) {
      linePath = `M${points[0].x},${points[0].y} L${points[1].x},${points[1].y}`;
    } else {
      linePath = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(0, i - 1)];
        const p1 = points[i];
        const p2 = points[Math.min(points.length - 1, i + 1)];
        const p3 = points[Math.min(points.length - 1, i + 2)];

        const tension = 0.3;
        const cp1x = p1.x + ((p2.x - p0.x) * tension);
        const cp1y = p1.y + ((p2.y - p0.y) * tension);
        const cp2x = p2.x - ((p3.x - p1.x) * tension);
        const cp2y = p2.y - ((p3.y - p1.y) * tension);

        linePath += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
      }
    }

    // Gradient fill area path (close at bottom)
    const bottomY = padding.top + chartH;
    const areaPath =
      linePath +
      ` L${points[points.length - 1].x.toFixed(1)},${bottomY}` +
      ` L${points[0].x.toFixed(1)},${bottomY} Z`;

    // Y-axis labels (5 ticks)
    const yLabels: { y: number; label: string }[] = [];
    const numTicks = 5;
    for (let i = 0; i < numTicks; i++) {
      const val = paddedMin + (paddedRange * i) / (numTicks - 1);
      yLabels.push({ y: toY(val), label: formatValue(val) });
    }

    // X-axis date labels: first, middle, last
    const xLabels: { x: number; label: string }[] = [];
    if (data.length >= 1) {
      xLabels.push({ x: toX(0), label: formatDateLabel(data[0].date) });
    }
    if (data.length >= 3) {
      const midIdx = Math.floor(data.length / 2);
      xLabels.push({
        x: toX(midIdx),
        label: formatDateLabel(data[midIdx].date),
      });
    }
    if (data.length >= 2) {
      xLabels.push({
        x: toX(data.length - 1),
        label: formatDateLabel(data[data.length - 1].date),
      });
    }

    // Grid lines at each Y tick
    const gridLines = yLabels.map((yl) => ({
      y: yl.y,
      x1: padding.left,
      x2: width - padding.right,
    }));

    return {
      linePath,
      areaPath,
      lineColor,
      yLabels,
      xLabels,
      gridLines,
      padding,
      chartH,
      bottomY,
    };
  }, [data, width, height, color]);

  if (!chartData) {
    return <View style={[styles.container, { width, height }]} />;
  }

  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0"
              stopColor={chartData.lineColor}
              stopOpacity={0.4}
            />
            <Stop
              offset="0.5"
              stopColor={chartData.lineColor}
              stopOpacity={0.1}
            />
            <Stop
              offset="1"
              stopColor={chartData.lineColor}
              stopOpacity={0}
            />
          </LinearGradient>
          <ClipPath id="chartClip">
            <Rect
              x={chartData.padding.left}
              y={chartData.padding.top}
              width={width - chartData.padding.left - chartData.padding.right}
              height={chartData.chartH}
            />
          </ClipPath>
        </Defs>

        {/* Grid lines */}
        {chartData.gridLines.map((g, i) => (
          <Line
            key={`grid-${i}`}
            x1={g.x1}
            y1={g.y}
            x2={g.x2}
            y2={g.y}
            stroke="rgba(255,255,255,0.05)"
            strokeWidth={1}
          />
        ))}

        {/* Y-axis labels */}
        {chartData.yLabels.map((yl, i) => (
          <SvgText
            key={`ylabel-${i}`}
            x={chartData.padding.left - 6}
            y={yl.y + 4}
            fontSize={9}
            fill={Colors.textMuted}
            textAnchor="end"
            fontFamily="monospace"
          >
            {yl.label}
          </SvgText>
        ))}

        {/* X-axis labels */}
        {chartData.xLabels.map((xl, i) => (
          <SvgText
            key={`xlabel-${i}`}
            x={xl.x}
            y={height - 8}
            fontSize={9}
            fill={Colors.textMuted}
            textAnchor="middle"
          >
            {xl.label}
          </SvgText>
        ))}

        {/* Gradient area fill */}
        {showGradient && (
          <Path
            d={chartData.areaPath}
            fill="url(#equityGradient)"
            clipPath="url(#chartClip)"
          />
        )}

        {/* Line */}
        <Path
          d={chartData.linePath}
          stroke={chartData.lineColor}
          strokeWidth={2}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
          clipPath="url(#chartClip)"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
  },
});
