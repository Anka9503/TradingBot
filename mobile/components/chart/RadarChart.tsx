import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Polygon,
  Line,
  Text as SvgText,
  Circle,
  G,
  Defs,
  LinearGradient,
  Stop,
  RadialGradient,
} from 'react-native-svg';
import { Colors } from '../../constants/colors';

interface RadarDimension {
  name: string;
  score: number;
}

interface RadarChartProps {
  dimensions: RadarDimension[];
  size?: number;
  overallScore?: number;
}

export function RadarChart({
  dimensions,
  size = 260,
  overallScore,
}: RadarChartProps) {
  const chartData = useMemo(() => {
    if (!dimensions || dimensions.length === 0) return null;

    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.35;
    const labelRadius = radius + 24;
    const numAxes = dimensions.length;
    const angleStep = (2 * Math.PI) / numAxes;
    // Start from top (-90 degrees)
    const startAngle = -Math.PI / 2;

    // Grid levels at 20%, 40%, 60%, 80%, 100%
    const gridLevels = [0.2, 0.4, 0.6, 0.8, 1.0];

    const gridPolygons = gridLevels.map((level) => {
      const points = Array.from({ length: numAxes }, (_, i) => {
        const angle = startAngle + angleStep * i;
        const r = radius * level;
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
      return { points, level };
    });

    // Axis lines from center to each vertex
    const axisLines = Array.from({ length: numAxes }, (_, i) => {
      const angle = startAngle + angleStep * i;
      const x2 = cx + radius * Math.cos(angle);
      const y2 = cy + radius * Math.sin(angle);
      return { x1: cx, y1: cy, x2, y2 };
    });

    // Score polygon
    const scorePoints = dimensions
      .map((dim, i) => {
        const angle = startAngle + angleStep * i;
        const clampedScore = Math.max(0, Math.min(100, dim.score));
        const r = radius * (clampedScore / 100);
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    // Score dots on each axis
    const scoreDots = dimensions.map((dim, i) => {
      const angle = startAngle + angleStep * i;
      const clampedScore = Math.max(0, Math.min(100, dim.score));
      const r = radius * (clampedScore / 100);
      return {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
        score: clampedScore,
      };
    });

    // Labels positioned around the perimeter
    const labels = dimensions.map((dim, i) => {
      const angle = startAngle + angleStep * i;
      const x = cx + labelRadius * Math.cos(angle);
      const y = cy + labelRadius * Math.sin(angle);

      // Determine text anchor based on position
      let textAnchor: 'start' | 'middle' | 'end' = 'middle';
      const normalizedAngle = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      if (normalizedAngle > Math.PI * 0.1 && normalizedAngle < Math.PI * 0.9) {
        textAnchor = 'start';
      } else if (normalizedAngle > Math.PI * 1.1 && normalizedAngle < Math.PI * 1.9) {
        textAnchor = 'end';
      }

      return {
        x,
        y,
        name: dim.name,
        score: Math.round(dim.score),
        textAnchor,
      };
    });

    return {
      cx,
      cy,
      gridPolygons,
      axisLines,
      scorePoints,
      scoreDots,
      labels,
    };
  }, [dimensions, size]);

  if (!chartData) {
    return <View style={[styles.container, { width: size, height: size }]} />;
  }

  const computedOverall =
    overallScore ??
    Math.round(
      dimensions.reduce((sum, d) => sum + d.score, 0) / dimensions.length
    );

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="radarFill" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={Colors.primary} stopOpacity={0.3} />
            <Stop offset="1" stopColor={Colors.accent} stopOpacity={0.15} />
          </LinearGradient>
          <LinearGradient id="radarStroke" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={Colors.primary} stopOpacity={1} />
            <Stop offset="1" stopColor={Colors.accent} stopOpacity={1} />
          </LinearGradient>
          <RadialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={Colors.gold} stopOpacity={0.2} />
            <Stop offset="1" stopColor={Colors.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {/* Grid polygons */}
        {chartData.gridPolygons.map((grid, i) => (
          <Polygon
            key={`grid-${i}`}
            points={grid.points}
            fill="none"
            stroke={Colors.glassBorder}
            strokeWidth={i === chartData.gridPolygons.length - 1 ? 1.5 : 0.5}
            strokeOpacity={i === chartData.gridPolygons.length - 1 ? 0.15 : 0.08}
          />
        ))}

        {/* Axis lines */}
        {chartData.axisLines.map((axis, i) => (
          <Line
            key={`axis-${i}`}
            x1={axis.x1}
            y1={axis.y1}
            x2={axis.x2}
            y2={axis.y2}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={1}
          />
        ))}

        {/* Score filled polygon — gradient */}
        <Polygon
          points={chartData.scorePoints}
          fill="url(#radarFill)"
          stroke="url(#radarStroke)"
          strokeWidth={2.5}
        />

        {/* Score dots with glow */}
        {chartData.scoreDots.map((dot, i) => (
          <G key={`dot-${i}`}>
            <Circle cx={dot.x} cy={dot.y} r={8} fill={Colors.primary} fillOpacity={0.15} />
            <Circle cx={dot.x} cy={dot.y} r={4} fill={Colors.primary} />
            <Circle cx={dot.x} cy={dot.y} r={2} fill="#fff" />
          </G>
        ))}

        {/* Labels */}
        {chartData.labels.map((label, i) => (
          <G key={`label-${i}`}>
            <SvgText
              x={label.x}
              y={label.y - 6}
              fontSize={10}
              fill={Colors.textSecondary}
              textAnchor={label.textAnchor}
              fontWeight="600"
            >
              {label.name}
            </SvgText>
            <SvgText
              x={label.x}
              y={label.y + 8}
              fontSize={11}
              fill={Colors.primary}
              textAnchor={label.textAnchor}
              fontWeight="700"
              fontFamily="monospace"
            >
              {label.score}
            </SvgText>
          </G>
        ))}

        {/* Center glow */}
        <Circle cx={chartData.cx} cy={chartData.cy} r={30} fill="url(#centerGlow)" />

        {/* Center circle */}
        <Circle
          cx={chartData.cx}
          cy={chartData.cy}
          r={24}
          fill={Colors.bgSurface}
          stroke={Colors.gold}
          strokeWidth={2}
          strokeOpacity={0.6}
        />
        <SvgText
          x={chartData.cx}
          y={chartData.cy + 1}
          fontSize={18}
          fill={Colors.gold}
          textAnchor="middle"
          fontWeight="bold"
          alignmentBaseline="central"
        >
          {computedOverall}
        </SvgText>
        <SvgText
          x={chartData.cx}
          y={chartData.cy + 16}
          fontSize={7}
          fill={Colors.textMuted}
          textAnchor="middle"
          fontWeight="600"
          letterSpacing={2}
        >
          SCORE
        </SvgText>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
