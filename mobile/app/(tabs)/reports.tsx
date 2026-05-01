import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadows } from '../../constants/colors';
import { Strings } from '../../constants/strings';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Card } from '../../components/ui/Card';
import { TradeRow } from '../../components/ui/TradeRow';
import { EquityCurve } from '../../components/chart/EquityCurve';
import { PLCalendar } from '../../components/chart/PLCalendar';
import { api } from '../../services/api';
import type {
  PerformanceReport,
  CalendarResponse,
  DailyPnL,
  ImportedTrade,
  SymbolBreakdown,
} from '../../types/api';

const SEGMENT_OPTIONS = [Strings.summary, Strings.byDays, Strings.byTrades];

function formatPnl(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}$${value.toFixed(2)}`;
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const weekdays = ['Ня', 'Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя'];
  const weekday = weekdays[d.getDay()];
  return `${month}/${day} (${weekday})`;
}

function getCurrentMonth(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function getCurrentMonthStr(): string {
  const { year, month } = getCurrentMonth();
  return `${year}-${String(month).padStart(2, '0')}`;
}

// ── Metric Card ───────────────────────────────────────────

function MetricCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

// ── Summary View ──────────────────────────────────────────

function SummaryView() {
  const { width: screenWidth } = useWindowDimensions();
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [calendarData, setCalendarData] = useState<CalendarResponse | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(getCurrentMonthStr);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [reportResult, calendarResult] = await Promise.all([
        api.getPerformanceReport(),
        api.getCalendarPnL(getCurrentMonth().year, getCurrentMonth().month),
      ]);
      setReport(reportResult);
      setCalendarData(calendarResult);
    } catch {
      // keep existing data
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    fetchData().finally(() => setIsLoading(false));
  }, [fetchData]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchData();
    setIsRefreshing(false);
  }, [fetchData]);

  const handleMonthChange = useCallback(async (newMonth: string) => {
    setCalendarMonth(newMonth);
    const [yearStr, monthStr] = newMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    try {
      const result = await api.getCalendarPnL(year, month);
      setCalendarData(result);
    } catch {
      // keep existing
    }
  }, []);

  const chartWidth = screenWidth - Spacing.lg * 2;

  const calendarDays = useMemo(() => {
    if (!calendarData) return [];
    return calendarData.days.map((d) => ({
      date: d.date,
      pnl: d.pnl,
      trade_count: d.trade_count,
    }));
  }, [calendarData]);

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="analytics-outline" size={48} color={Colors.textMuted} />
        <Text style={styles.emptyText}>{Strings.noData}</Text>
      </View>
    );
  }

  const pnlColor = report.net_pnl >= 0 ? Colors.success : Colors.danger;

  return (
    <ScrollView
      style={styles.subViewContainer}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          tintColor={Colors.primary}
        />
      }
    >
      {/* Key Metrics Grid */}
      <Text style={styles.sectionTitle}>{Strings.performance}</Text>
      <View style={styles.metricsGrid}>
        <MetricCard
          label={Strings.netPnL}
          value={formatPnl(report.net_pnl)}
          color={pnlColor}
        />
        <MetricCard
          label={Strings.tradeWinRate}
          value={formatPercent(report.win_rate)}
          color={report.win_rate >= 50 ? Colors.success : Colors.danger}
        />
        <MetricCard
          label={Strings.profitFactor}
          value={report.profit_factor.toFixed(2)}
          color={report.profit_factor >= 1 ? Colors.success : Colors.danger}
        />
        <MetricCard
          label={Strings.maxDrawdown}
          value={formatPnl(-Math.abs(report.max_drawdown))}
          color={Colors.danger}
        />
        <MetricCard
          label={Strings.largestWin}
          value={formatPnl(report.largest_win)}
          color={Colors.success}
        />
        <MetricCard
          label={Strings.largestLoss}
          value={formatPnl(report.largest_loss)}
          color={Colors.danger}
        />
      </View>

      {/* Cumulative P&L Chart */}
      {report.cumulative_pnl && report.cumulative_pnl.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>{Strings.cumulativePnL}</Text>
          <Card>
            <EquityCurve
              data={report.cumulative_pnl}
              width={chartWidth - 32}
              height={200}
            />
          </Card>
        </>
      )}

      {/* P&L Calendar */}
      <Text style={styles.sectionTitle}>{Strings.pnlCalendar}</Text>
      <PLCalendar
        data={calendarDays}
        month={calendarMonth}
        onMonthChange={handleMonthChange}
      />

      {/* By Symbol Breakdown */}
      {report.by_symbol && report.by_symbol.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>{Strings.bySymbol}</Text>
          {report.by_symbol.map((sym) => (
            <SymbolRow key={sym.symbol} data={sym} />
          ))}
        </>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

function SymbolRow({ data }: { data: SymbolBreakdown }) {
  const pnlColor = data.pnl >= 0 ? Colors.success : Colors.danger;
  const winRateColor = data.win_rate >= 50 ? Colors.success : Colors.danger;

  return (
    <View style={styles.symbolRow}>
      <View style={styles.symbolLeft}>
        <Text style={styles.symbolName}>{data.symbol}</Text>
        <Text style={styles.symbolMeta}>
          {data.trades} {Strings.trades} | {Strings.tradeWinRate}: {data.win_rate.toFixed(0)}%
        </Text>
      </View>
      <View style={styles.symbolRight}>
        <Text style={[styles.symbolPnl, { color: pnlColor }]}>
          {formatPnl(data.pnl)}
        </Text>
        <Text style={styles.symbolWinLoss}>
          <Text style={{ color: Colors.success }}>{data.wins}W</Text>
          {' / '}
          <Text style={{ color: Colors.danger }}>{data.losses}L</Text>
        </Text>
      </View>
    </View>
  );
}

// ── Days View ─────────────────────────────────────────────

function DaysView() {
  const [days, setDays] = useState<DailyPnL[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchDays = useCallback(async () => {
    try {
      const result = await api.getDailyStats();
      setDays(result);
    } catch {
      setDays([]);
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    fetchDays().finally(() => setIsLoading(false));
  }, [fetchDays]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchDays();
    setIsRefreshing(false);
  }, [fetchDays]);

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (days.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="calendar-outline" size={48} color={Colors.textMuted} />
        <Text style={styles.emptyText}>{Strings.noData}</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={days}
      keyExtractor={(item) => item.date}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      ItemSeparatorComponent={() => <View style={{ height: Spacing.sm }} />}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          tintColor={Colors.primary}
        />
      }
      renderItem={({ item }) => {
        const pnlColor = item.pnl >= 0 ? Colors.success : Colors.danger;
        return (
          <Card>
            <View style={styles.dayRowMain}>
              <View style={styles.dayRowLeft}>
                <Text style={styles.dayDate}>{formatDate(item.date)}</Text>
                <Text style={styles.dayTradeCount}>
                  {item.trade_count} {Strings.trades}
                </Text>
              </View>
              <View style={styles.dayRowRight}>
                <Text style={[styles.dayPnl, { color: pnlColor }]}>
                  {formatPnl(item.pnl)}
                </Text>
                <Text style={styles.dayWinLoss}>
                  <Text style={{ color: Colors.success }}>{item.wins}W</Text>
                  {' / '}
                  <Text style={{ color: Colors.danger }}>{item.losses}L</Text>
                </Text>
              </View>
            </View>
          </Card>
        );
      }}
    />
  );
}

// ── Trades View ───────────────────────────────────────────

function TradesView() {
  const [trades, setTrades] = useState<ImportedTrade[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchTrades = useCallback(async () => {
    try {
      const result = await api.getTradesList({ limit: 100 });
      setTrades(result.trades);
    } catch {
      setTrades([]);
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    fetchTrades().finally(() => setIsLoading(false));
  }, [fetchTrades]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchTrades();
    setIsRefreshing(false);
  }, [fetchTrades]);

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (trades.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="swap-horizontal-outline" size={48} color={Colors.textMuted} />
        <Text style={styles.emptyText}>{Strings.noTrades}</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={trades}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      ItemSeparatorComponent={() => <View style={{ height: Spacing.sm }} />}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          tintColor={Colors.primary}
        />
      }
      renderItem={({ item }) => <TradeRow trade={item} />}
    />
  );
}

// ── Main Reports Screen ───────────────────────────────────

export default function ReportsScreen() {
  const [selectedTab, setSelectedTab] = useState(0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{Strings.reports}</Text>
      </View>

      <View style={styles.segmentWrapper}>
        <SegmentedControl
          options={SEGMENT_OPTIONS}
          selectedIndex={selectedTab}
          onSelect={setSelectedTab}
        />
      </View>

      {selectedTab === 0 && <SummaryView />}
      {selectedTab === 1 && <DaysView />}
      {selectedTab === 2 && <TradesView />}
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgDark,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: Colors.accent,
    letterSpacing: 2,
  },
  segmentWrapper: {
    paddingHorizontal: 20,
    marginBottom: Spacing.lg,
  },

  // Sub-view container
  subViewContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingVertical: 60,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '500',
  },

  // Section title
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 24,
    marginBottom: Spacing.md,
    letterSpacing: 0.3,
  },

  // Metrics grid
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    width: '48%',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: 16,
    gap: 8,
    ...Shadows.cardDefault,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  metricValue: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },

  // Symbol breakdown
  symbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: 16,
    marginBottom: 10,
    ...Shadows.cardDefault,
  },
  symbolLeft: {
    flex: 1,
    gap: 5,
  },
  symbolName: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  symbolMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  symbolRight: {
    alignItems: 'flex-end',
    gap: 5,
  },
  symbolPnl: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  symbolWinLoss: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },

  // Day row
  dayRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayRowLeft: {
    gap: 5,
  },
  dayRowRight: {
    alignItems: 'flex-end',
    gap: 5,
  },
  dayDate: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  dayTradeCount: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  dayPnl: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  dayWinLoss: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
});
