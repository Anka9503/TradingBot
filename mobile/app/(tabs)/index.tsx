import React, { useState, useEffect, useCallback } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  useWindowDimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { Colors, Spacing, Radius, Shadows } from '../../constants/colors';
import { Strings } from '../../constants/strings';
import { RadarChart } from '../../components/chart/RadarChart';
import { EquityCurve } from '../../components/chart/EquityCurve';
import { PLCalendar } from '../../components/chart/PLCalendar';
import { TradeRow } from '../../components/ui/TradeRow';
import { api } from '../../services/api';
import type {
  PerformanceStats,
  AnkaScore,
  PerformanceReport,
  CalendarResponse,
  ImportedTrade,
} from '../../types/api';

function formatPnl(value: number): string {
  const sign = value >= 0 ? '+' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${sign}$${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}$${(value / 1_000).toFixed(0)}K`;
  if (abs >= 1_000) return `${sign}$${(value / 1_000).toFixed(1)}K`;
  return `${sign}$${value.toFixed(2)}`;
}

/* ── Gradient background for hero card ── */
function GradientBg({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="heroBg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#0a1628" stopOpacity={1} />
          <Stop offset="0.5" stopColor="#0d1f3c" stopOpacity={1} />
          <Stop offset="1" stopColor="#0a1628" stopOpacity={1} />
        </LinearGradient>
        <LinearGradient id="heroGlow" x1="0.5" y1="0" x2="0.5" y2="1">
          <Stop offset="0" stopColor={Colors.primary} stopOpacity={0.08} />
          <Stop offset="1" stopColor={Colors.primary} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#heroBg)" />
      <Rect x={0} y={0} width={width} height={height} fill="url(#heroGlow)" />
    </Svg>
  );
}

/* ── Small stat chip ── */
function StatChip({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={[cs.chip, { borderColor: `${color}30` }]}>
      <View style={[cs.chipDot, { backgroundColor: color }]} />
      <View>
        <Text style={cs.chipLabel}>{label}</Text>
        <Text style={[cs.chipValue, { color }]}>{value}</Text>
      </View>
    </View>
  );
}

/* ── Section header ── */
function SectionHeader({
  icon,
  iconColor,
  title,
  right,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={cs.secHeader}>
      <View style={cs.secLeft}>
        <View style={[cs.secIcon, { backgroundColor: `${iconColor}15` }]}>
          <Ionicons name={icon} size={14} color={iconColor} />
        </View>
        <Text style={cs.secTitle}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

export default function DashboardScreen() {
  const { width } = useWindowDimensions();
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const [stats, setStats] = useState<PerformanceStats | null>(null);
  const [ankaScore, setAnkaScore] = useState<AnkaScore | null>(null);
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [calendarData, setCalendarData] = useState<CalendarResponse | null>(null);
  const [recentTrades, setRecentTrades] = useState<ImportedTrade[]>([]);
  const [accountBalance, setAccountBalance] = useState<number | null>(null);

  const now = new Date();
  const [calendarMonth, setCalendarMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );

  const fetchAllData = useCallback(async () => {
    try {
      const [statsRes, ankaRes, reportRes, tradesRes] = await Promise.all([
        api.getTradeStats().catch(() => null),
        api.getAnkaScore().catch(() => null),
        api.getPerformanceReport().catch(() => null),
        api.getTradesList({ limit: 5 }).catch(() => null),
      ]);
      if (statsRes) setStats(statsRes);
      if (ankaRes) setAnkaScore(ankaRes);
      if (reportRes) setReport(reportRes);
      if (tradesRes) setRecentTrades(tradesRes.trades);

      const [yearStr, monthStr] = calendarMonth.split('-');
      const calRes = await api
        .getCalendarPnL(parseInt(yearStr, 10), parseInt(monthStr, 10))
        .catch(() => null);
      if (calRes) setCalendarData(calRes);

      try {
        const mt5 = await api.mt5AccountData();
        if (mt5?.balance !== undefined) setAccountBalance(mt5.balance);
      } catch {}
    } catch {}
  }, [calendarMonth]);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    fetchAllData().finally(() => { if (mounted) setIsLoading(false); });
    return () => { mounted = false; };
  }, [fetchAllData]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchAllData();
    setIsRefreshing(false);
  }, [fetchAllData]);

  const handleImport = useCallback(async () => {
    setIsImporting(true);
    try {
      const result = await api.importTrades();
      Alert.alert(Strings.importSuccess, `${Strings.importedCount}: ${result.imported}\n${Strings.skippedCount}: ${result.skipped}`);
      await fetchAllData();
    } catch (err: any) {
      Alert.alert(Strings.error, err?.message || Strings.tryAgain);
    } finally { setIsImporting(false); }
  }, [fetchAllData]);

  const handleCalendarMonthChange = useCallback(async (newMonth: string) => {
    setCalendarMonth(newMonth);
    const [yearStr, monthStr] = newMonth.split('-');
    try {
      const calRes = await api.getCalendarPnL(parseInt(yearStr, 10), parseInt(monthStr, 10));
      setCalendarData(calRes);
    } catch {}
  }, []);

  const netPnl = stats?.net_pnl ?? 0;
  const winRate = stats?.win_rate ?? 0;
  const profitFactor = stats?.profit_factor ?? 0;
  const avgWin = stats?.avg_win ?? 0;
  const avgLoss = stats?.avg_loss ?? 0;
  const avgRatio = avgLoss !== 0 ? Math.abs(avgWin / avgLoss) : 0;
  const totalTrades = stats?.total_trades ?? 0;

  const cumulativePnlData = (report?.cumulative_pnl ?? []).map((p) => ({ date: p.date, value: p.value }));
  const calendarDays = (calendarData?.days ?? []).map((d) => ({ date: d.date, pnl: d.pnl, trade_count: d.trade_count }));

  if (isLoading) {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <View style={s.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={s.loadText}>{Strings.loading}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={Colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ═══════════════ HERO SECTION ═══════════════ */}
        <View style={s.hero}>
          <GradientBg width={width} height={260} />

          {/* Header row */}
          <View style={s.headerRow}>
            <View>
              <Text style={s.brand}>ANKA</Text>
              <Text style={s.brandSub}>TRADING PLATFORM</Text>
            </View>
            <TouchableOpacity
              style={s.importBtn}
              onPress={handleImport}
              disabled={isImporting}
              activeOpacity={0.7}
            >
              {isImporting ? (
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : (
                <Ionicons name="sync-outline" size={18} color={Colors.primary} />
              )}
            </TouchableOpacity>
          </View>

          {/* Big P&L */}
          <View style={s.heroPnl}>
            <Text style={s.heroPnlLabel}>{Strings.netPnL}</Text>
            <Text style={[s.heroPnlValue, { color: netPnl >= 0 ? Colors.success : Colors.danger }]}>
              {formatPnl(netPnl)}
            </Text>
          </View>

          {/* Stat chips row */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.chipsRow}
          >
            <StatChip label={Strings.totalTrades} value={String(totalTrades)} color={Colors.primary} icon="layers-outline" />
            <StatChip label={Strings.tradeWinRate} value={`${winRate.toFixed(1)}%`} color={Colors.success} icon="trophy-outline" />
            <StatChip label={Strings.profitFactor} value={profitFactor.toFixed(2)} color={Colors.accent} icon="trending-up-outline" />
            <StatChip label={Strings.avgWinLoss} value={avgRatio.toFixed(2)} color={Colors.warning} icon="swap-vertical-outline" />
            {accountBalance !== null && (
              <StatChip label={Strings.accountBalance} value={`$${accountBalance.toFixed(0)}`} color={Colors.gold} icon="briefcase-outline" />
            )}
          </ScrollView>
        </View>

        {/* ═══════════════ ANKA SCORE ═══════════════ */}
        {ankaScore && (
          <View style={s.section}>
            <SectionHeader
              icon="diamond-outline"
              iconColor={Colors.gold}
              title={Strings.ankaScore}
              right={
                <View style={cs.goldBadge}>
                  <Text style={cs.goldBadgeText}>{ankaScore.overall}</Text>
                </View>
              }
            />
            <View style={s.cardWrap}>
              <View style={s.radarWrap}>
                <RadarChart
                  dimensions={ankaScore.dimensions.map((d) => ({ name: d.name, score: d.score }))}
                  size={Math.min(width - 64, 300)}
                  overallScore={ankaScore.overall}
                />
              </View>
            </View>
          </View>
        )}

        {/* ═══════════════ EQUITY CURVE ═══════════════ */}
        {cumulativePnlData.length > 0 && (
          <View style={s.section}>
            <SectionHeader icon="analytics-outline" iconColor={Colors.primary} title={Strings.cumulativePnL} />
            <View style={s.cardWrap}>
              <EquityCurve data={cumulativePnlData} width={width - 48} height={220} />
            </View>
          </View>
        )}

        {/* ═══════════════ P&L CALENDAR ═══════════════ */}
        <View style={s.section}>
          <SectionHeader icon="calendar-outline" iconColor={Colors.accent} title={Strings.pnlCalendar} />
          <View style={s.cardWrap}>
            <PLCalendar data={calendarDays} month={calendarMonth} onMonthChange={handleCalendarMonthChange} />
          </View>
        </View>

        {/* ═══════════════ RECENT TRADES ═══════════════ */}
        <View style={s.section}>
          <SectionHeader
            icon="list-outline"
            iconColor={Colors.primary}
            title={Strings.recentTrades}
            right={
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/journal')}
                style={cs.viewAllBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={cs.viewAllText}>{Strings.viewAll}</Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
              </TouchableOpacity>
            }
          />
          {recentTrades.length === 0 ? (
            <View style={s.emptyWrap}>
              <Ionicons name="cube-outline" size={32} color={Colors.textMuted} />
              <Text style={s.emptyText}>{Strings.noTrades}</Text>
            </View>
          ) : (
            <View style={s.tradesList}>
              {recentTrades.map((trade, i) => (
                <View key={trade.id} style={i < recentTrades.length - 1 ? { marginBottom: 10 } : undefined}>
                  <TradeRow trade={trade} />
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

/* ── Main layout styles ── */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bgDark },
  scroll: { flex: 1 },
  content: { paddingBottom: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadText: { color: Colors.textMuted, fontSize: 14, fontWeight: '500' },

  // Hero
  hero: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  brand: {
    fontSize: 26,
    fontWeight: '900',
    color: Colors.primary,
    letterSpacing: 4,
  },
  brandSub: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 3,
    marginTop: -2,
  },
  importBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: `${Colors.primary}12`,
    borderWidth: 1,
    borderColor: `${Colors.primary}25`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPnl: {
    alignItems: 'center',
    marginBottom: 24,
  },
  heroPnlLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 3,
    marginBottom: 6,
  },
  heroPnlValue: {
    fontSize: 44,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    letterSpacing: -2,
  },
  chipsRow: {
    paddingRight: 20,
    gap: 10,
  },

  // Sections
  section: {
    paddingHorizontal: 20,
    marginTop: 28,
  },
  cardWrap: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: 16,
    ...Shadows.cardDefault,
  },
  radarWrap: {
    alignItems: 'center',
  },

  // Trades
  tradesList: {},
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
});

/* ── Component styles ── */
const cs = StyleSheet.create({
  // Stat chip
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minWidth: 120,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  chipLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipValue: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },

  // Section header
  secHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  secLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  secIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.2,
  },

  // Anka Score badge
  goldBadge: {
    backgroundColor: Colors.goldGlow,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderColor: Colors.gold,
  },
  goldBadgeText: {
    color: Colors.gold,
    fontSize: 16,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },

  // View all
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllText: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
});
