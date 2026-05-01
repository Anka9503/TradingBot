import React, { useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { Colors, Radius } from '../../constants/colors';

interface PLDayData {
  date: string;
  pnl: number;
  trade_count: number;
}

interface PLCalendarProps {
  data: PLDayData[];
  month: string; // YYYY-MM
  onDayPress?: (date: string) => void;
  onMonthChange?: (month: string) => void;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatPnl(value: number): string {
  const abs = Math.abs(value);
  const prefix = value >= 0 ? '+' : '-';
  if (abs >= 1_000_000) return `${prefix}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${prefix}$${(abs / 1_000).toFixed(0)}K`;
  if (abs >= 1_000) return `${prefix}$${(abs / 1_000).toFixed(1)}K`;
  return `${prefix}$${abs.toFixed(0)}`;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  // 0 = Sunday in JS, convert to Monday-based (0 = Monday)
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1;
}

export function PLCalendar({
  data,
  month,
  onDayPress,
  onMonthChange,
}: PLCalendarProps) {
  const calendarData = useMemo(() => {
    const [yearStr, monthStr] = month.split('-');
    const year = parseInt(yearStr, 10);
    const monthIdx = parseInt(monthStr, 10) - 1; // 0-based

    if (isNaN(year) || isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
      return null;
    }

    const daysInMonth = getDaysInMonth(year, monthIdx);
    const firstDayOffset = getFirstDayOfWeek(year, monthIdx);

    // Build a lookup map from date string to data
    const dataMap = new Map<string, PLDayData>();
    if (data) {
      for (const d of data) {
        dataMap.set(d.date, d);
      }
    }

    // Determine max absolute PnL for intensity scaling
    let maxAbsPnl = 0;
    if (data) {
      for (const d of data) {
        const abs = Math.abs(d.pnl);
        if (abs > maxAbsPnl) maxAbsPnl = abs;
      }
    }

    // Build weeks grid
    const weeks: (
      | { day: number; dateStr: string; data: PLDayData | undefined }
      | null
    )[][] = [];
    let currentWeek: (
      | { day: number; dateStr: string; data: PLDayData | undefined }
      | null
    )[] = [];

    // Fill leading empty cells
    for (let i = 0; i < firstDayOffset; i++) {
      currentWeek.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(monthIdx + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const dateStr = `${year}-${mm}-${dd}`;
      const dayData = dataMap.get(dateStr);
      currentWeek.push({ day, dateStr, data: dayData });

      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }

    // Fill trailing empty cells in the last week
    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      weeks.push(currentWeek);
    }

    const monthLabel = `${MONTH_NAMES[monthIdx]} ${year}`;

    // Compute prev/next month strings
    let prevMonth: string;
    let nextMonth: string;
    if (monthIdx === 0) {
      prevMonth = `${year - 1}-12`;
    } else {
      prevMonth = `${year}-${String(monthIdx).padStart(2, '0')}`;
    }
    if (monthIdx === 11) {
      nextMonth = `${year + 1}-01`;
    } else {
      nextMonth = `${year}-${String(monthIdx + 2).padStart(2, '0')}`;
    }

    return { weeks, monthLabel, maxAbsPnl, prevMonth, nextMonth };
  }, [data, month]);

  const handlePrev = useCallback(() => {
    if (calendarData && onMonthChange) {
      onMonthChange(calendarData.prevMonth);
    }
  }, [calendarData, onMonthChange]);

  const handleNext = useCallback(() => {
    if (calendarData && onMonthChange) {
      onMonthChange(calendarData.nextMonth);
    }
  }, [calendarData, onMonthChange]);

  if (!calendarData) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      {/* Month header with navigation */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handlePrev}
          style={styles.navButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.navArrow}>{'<'}</Text>
        </TouchableOpacity>
        <Text style={styles.monthLabel}>{calendarData.monthLabel}</Text>
        <TouchableOpacity
          onPress={handleNext}
          style={styles.navButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.navArrow}>{'>'}</Text>
        </TouchableOpacity>
      </View>

      {/* Day-of-week header */}
      <View style={styles.weekRow}>
        {DAY_LABELS.map((label) => (
          <View key={label} style={styles.dayHeaderCell}>
            <Text style={styles.dayHeaderText}>{label}</Text>
          </View>
        ))}
      </View>

      {/* Calendar weeks */}
      {calendarData.weeks.map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((cell, ci) => {
            if (!cell) {
              return <View key={ci} style={styles.dayCell} />;
            }

            const dayData = cell.data;
            const hasPnl = dayData !== undefined && dayData.pnl !== 0;
            const isProfit = dayData ? dayData.pnl > 0 : false;
            const isLoss = dayData ? dayData.pnl < 0 : false;

            // Background color intensity based on magnitude
            let bgColor = 'transparent';
            if (hasPnl && calendarData.maxAbsPnl > 0) {
              const intensity = Math.min(
                1,
                Math.abs(dayData!.pnl) / calendarData.maxAbsPnl
              );
              // Scale opacity from 0.08 to 0.35
              const opacity = 0.08 + intensity * 0.27;
              bgColor = isProfit
                ? `rgba(0, 255, 136, ${opacity})`
                : `rgba(255, 77, 106, ${opacity})`;
            }

            const pnlColor = isProfit
              ? Colors.success
              : isLoss
              ? Colors.danger
              : Colors.textMuted;

            return (
              <Pressable
                key={ci}
                style={[styles.dayCell, { backgroundColor: bgColor }]}
                onPress={() => onDayPress?.(cell.dateStr)}
              >
                <Text style={styles.dayNumber}>{cell.day}</Text>
                {hasPnl && (
                  <Text
                    style={[styles.pnlText, { color: pnlColor }]}
                    numberOfLines={1}
                  >
                    {formatPnl(dayData!.pnl)}
                  </Text>
                )}
                {dayData && dayData.trade_count > 0 && (
                  <Text style={styles.tradeCount}>
                    {dayData.trade_count}t
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
    borderRadius: Radius.lg,
    padding: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  navButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
  navArrow: {
    color: Colors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  monthLabel: {
    color: Colors.textMain,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  weekRow: {
    flexDirection: 'row',
  },
  dayHeaderCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  dayHeaderText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '500',
  },
  dayCell: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    margin: 1.5,
    padding: 2,
  },
  dayNumber: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  pnlText: {
    fontSize: 8,
    fontWeight: '600',
    fontFamily: 'monospace' as never,
    marginTop: 1,
  },
  tradeCount: {
    color: Colors.textMuted,
    fontSize: 7,
    marginTop: 0,
  },
});
