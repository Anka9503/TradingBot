import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import Svg, { Rect, Text as SvgText, G } from 'react-native-svg';
import { Colors } from '../../constants/colors';

interface HeatmapDataPoint {
  date: string;
  value: number;
}

interface HeatmapCalendarProps {
  data: HeatmapDataPoint[];
  months?: number;
}

const CELL_SIZE = 11;
const CELL_GAP = 2;
const CELL_STEP = CELL_SIZE + CELL_GAP;
const DAY_LABEL_WIDTH = 28;
const MONTH_LABEL_HEIGHT = 16;

const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', ''];
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function getMonday(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function getOpacity(value: number, maxValue: number): number {
  if (maxValue === 0 || value === 0) return 0.06;
  const ratio = Math.min(1, value / maxValue);
  // Scale from 0.1 to 1.0
  return 0.1 + ratio * 0.9;
}

export function HeatmapCalendar({
  data,
  months = 3,
}: HeatmapCalendarProps) {
  const heatmapData = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Calculate the start date: go back N months
    const startDate = new Date(today);
    startDate.setMonth(startDate.getMonth() - months);
    // Align to the Monday of that week
    const firstMonday = getMonday(startDate);

    // Build a lookup map
    const valueMap = new Map<string, number>();
    let maxValue = 0;
    if (data) {
      for (const d of data) {
        valueMap.set(d.date, d.value);
        if (d.value > maxValue) maxValue = d.value;
      }
    }

    // Generate all weeks from firstMonday to today
    const weeks: { dateKey: string; value: number; dayOfWeek: number }[][] = [];
    const monthLabels: { label: string; weekIndex: number }[] = [];
    let currentDate = new Date(firstMonday);
    let currentWeek: { dateKey: string; value: number; dayOfWeek: number }[] = [];
    let weekIndex = 0;
    let lastMonthSeen = -1;

    while (currentDate <= today) {
      const dayOfWeek = currentDate.getDay();
      // Convert to Monday-based: Mon=0, Tue=1, ..., Sun=6
      const mondayBased = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const dateKey = formatDateKey(currentDate);
      const value = valueMap.get(dateKey) ?? 0;

      currentWeek.push({ dateKey, value, dayOfWeek: mondayBased });

      // Track month labels at the start of each new month
      const currentMonth = currentDate.getMonth();
      if (currentMonth !== lastMonthSeen) {
        monthLabels.push({
          label: MONTH_NAMES[currentMonth],
          weekIndex,
        });
        lastMonthSeen = currentMonth;
      }

      // End of week (Sunday) or last day
      if (mondayBased === 6) {
        weeks.push(currentWeek);
        currentWeek = [];
        weekIndex++;
      }

      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Push any remaining partial week
    if (currentWeek.length > 0) {
      weeks.push(currentWeek);
    }

    const totalWeeks = weeks.length;
    const svgWidth = DAY_LABEL_WIDTH + totalWeeks * CELL_STEP + 4;
    const svgHeight = MONTH_LABEL_HEIGHT + 7 * CELL_STEP + 4;

    return { weeks, monthLabels, maxValue, svgWidth, svgHeight };
  }, [data, months]);

  if (!heatmapData || heatmapData.weeks.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.emptyText}>No activity data</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Svg
          width={heatmapData.svgWidth}
          height={heatmapData.svgHeight}
        >
          {/* Month labels on top */}
          {heatmapData.monthLabels.map((ml, i) => (
            <SvgText
              key={`month-${i}`}
              x={DAY_LABEL_WIDTH + ml.weekIndex * CELL_STEP}
              y={MONTH_LABEL_HEIGHT - 4}
              fontSize={9}
              fill={Colors.textMuted}
            >
              {ml.label}
            </SvgText>
          ))}

          {/* Day labels on left (Mon, Wed, Fri) */}
          {DAY_LABELS.map((label, i) =>
            label ? (
              <SvgText
                key={`day-${i}`}
                x={0}
                y={MONTH_LABEL_HEIGHT + i * CELL_STEP + CELL_SIZE - 1}
                fontSize={8}
                fill={Colors.textMuted}
              >
                {label}
              </SvgText>
            ) : null
          )}

          {/* Heatmap cells */}
          {heatmapData.weeks.map((week, wi) => (
            <G key={`week-${wi}`}>
              {week.map((cell) => {
                const x = DAY_LABEL_WIDTH + wi * CELL_STEP;
                const y = MONTH_LABEL_HEIGHT + cell.dayOfWeek * CELL_STEP;
                const opacity = getOpacity(cell.value, heatmapData.maxValue);
                const fillColor =
                  cell.value === 0 ? Colors.glassBorder : Colors.primary;
                const fillOpacity = cell.value === 0 ? 1 : opacity;

                return (
                  <Rect
                    key={cell.dateKey}
                    x={x}
                    y={y}
                    width={CELL_SIZE}
                    height={CELL_SIZE}
                    rx={2}
                    fill={fillColor}
                    fillOpacity={fillOpacity}
                  />
                );
              })}
            </G>
          ))}
        </Svg>
      </ScrollView>

      {/* Legend */}
      <View style={styles.legend}>
        <Text style={styles.legendText}>Less</Text>
        {[0.1, 0.3, 0.5, 0.7, 1.0].map((opacity, i) => (
          <View
            key={`legend-${i}`}
            style={[
              styles.legendCell,
              {
                backgroundColor: Colors.primary,
                opacity: i === 0 ? 0.15 : opacity,
              },
            ]}
          />
        ))}
        <Text style={styles.legendText}>More</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingVertical: 4,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    padding: 20,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 8,
    gap: 3,
  },
  legendText: {
    color: Colors.textMuted,
    fontSize: 9,
    marginHorizontal: 4,
  },
  legendCell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderRadius: 2,
  },
});
