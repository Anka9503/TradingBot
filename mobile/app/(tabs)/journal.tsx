import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadows } from '../../constants/colors';
import { Strings } from '../../constants/strings';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { TradeRow } from '../../components/ui/TradeRow';
import { MoodSelector } from '../../components/ui/MoodSelector';
import { JournalEditor } from '../../components/ui/JournalEditor';
import { Card } from '../../components/ui/Card';
import { api } from '../../services/api';
import type {
  JournalDay,
  ImportedTrade,
  JournalDayResponse,
  DailyJournalEntry,
} from '../../types/api';

const MOOD_EMOJIS: Record<number, string> = {
  1: '\uD83D\uDE2B',
  2: '\uD83D\uDE1F',
  3: '\uD83D\uDE10',
  4: '\uD83D\uDE0A',
  5: '\uD83E\uDD29',
};

const SEGMENT_OPTIONS = [Strings.dayView, Strings.tradeView, Strings.notebook];

const MONTH_NAMES_MN = [
  '1-р сар', '2-р сар', '3-р сар', '4-р сар',
  '5-р сар', '6-р сар', '7-р сар', '8-р сар',
  '9-р сар', '10-р сар', '11-р сар', '12-р сар',
];

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const weekdays = ['Ня', 'Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя'];
  const weekday = weekdays[d.getDay()];
  return `${month}/${day} (${weekday})`;
}

function formatPnl(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}$${value.toFixed(2)}`;
}

function getTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function parseMonth(monthStr: string): { year: number; month: number } {
  const [y, m] = monthStr.split('-').map(Number);
  return { year: y, month: m };
}

function shiftMonth(monthStr: string, delta: number): string {
  const { year, month } = parseMonth(monthStr);
  const d = new Date(year, month - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthStr: string): string {
  const { year, month } = parseMonth(monthStr);
  return `${year} ${MONTH_NAMES_MN[month - 1]}`;
}

function formatDateDisplay(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const weekdays = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
  const weekday = weekdays[d.getDay()];
  return `${y}.${String(m).padStart(2, '0')}.${String(day).padStart(2, '0')} ${weekday}`;
}

// ── Day View ───────────────────────────────────────────────

function DayView({ onSelectDate }: { onSelectDate: (date: string) => void }) {
  const [month, setMonth] = useState(getCurrentMonth);
  const [days, setDays] = useState<JournalDay[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchDays = useCallback(async (m: string) => {
    setIsLoading(true);
    try {
      const result = await api.getJournalDays(m);
      setDays(result);
    } catch {
      setDays([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDays(month);
  }, [month, fetchDays]);

  const handlePrevMonth = () => setMonth((m) => shiftMonth(m, -1));
  const handleNextMonth = () => setMonth((m) => shiftMonth(m, 1));

  return (
    <View style={styles.subViewContainer}>
      <View style={styles.monthNav}>
        <TouchableOpacity onPress={handlePrevMonth} hitSlop={12} activeOpacity={0.6}>
          <Ionicons name="chevron-back" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.monthLabel}>{formatMonthLabel(month)}</Text>
        <TouchableOpacity onPress={handleNextMonth} hitSlop={12} activeOpacity={0.6}>
          <Ionicons name="chevron-forward" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : days.length === 0 ? (
        <View style={styles.centerContainer}>
          <Ionicons name="calendar-outline" size={48} color={Colors.textMuted} />
          <Text style={styles.emptyText}>{Strings.noData}</Text>
        </View>
      ) : (
        <FlatList
          data={days}
          keyExtractor={(item) => item.date}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const pnlColor = item.pnl >= 0 ? Colors.success : Colors.danger;
            return (
              <TouchableOpacity
                style={styles.dayRow}
                onPress={() => onSelectDate(item.date)}
                activeOpacity={0.7}
              >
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
                  {item.mood !== null && item.mood in MOOD_EMOJIS && (
                    <Text style={styles.dayMood}>{MOOD_EMOJIS[item.mood]}</Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

// ── Trade View ─────────────────────────────────────────────

function TradeView() {
  const [trades, setTrades] = useState<ImportedTrade[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchTrades = useCallback(async () => {
    try {
      const result = await api.getTradesList();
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

  const handleImport = useCallback(async () => {
    setIsImporting(true);
    try {
      const result = await api.importTrades();
      Alert.alert(
        Strings.importSuccess,
        `${Strings.importedCount}: ${result.imported}\n${Strings.skippedCount}: ${result.skipped}`
      );
      await fetchTrades();
    } catch (err: any) {
      Alert.alert(Strings.error, err?.message || Strings.tryAgain);
    } finally {
      setIsImporting(false);
    }
  }, [fetchTrades]);

  return (
    <View style={styles.subViewContainer}>
      <TouchableOpacity
        style={styles.importBtn}
        onPress={handleImport}
        disabled={isImporting}
        activeOpacity={0.7}
      >
        {isImporting ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Ionicons name="cloud-download-outline" size={18} color="#fff" />
        )}
        <Text style={styles.importBtnText}>
          {isImporting ? Strings.importing : Strings.importTrades}
        </Text>
      </TouchableOpacity>

      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : trades.length === 0 ? (
        <View style={styles.centerContainer}>
          <Ionicons name="swap-horizontal-outline" size={48} color={Colors.textMuted} />
          <Text style={styles.emptyText}>{Strings.noTrades}</Text>
        </View>
      ) : (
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
      )}
    </View>
  );
}

// ── Notebook View ──────────────────────────────────────────

function NotebookView({ initialDate }: { initialDate: string }) {
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [journalData, setJournalData] = useState<JournalDayResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [preMarketNotes, setPreMarketNotes] = useState('');
  const [postMarketNotes, setPostMarketNotes] = useState('');
  const [mood, setMood] = useState<number | null>(null);
  const [lessonsLearned, setLessonsLearned] = useState('');

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const journalIdRef = useRef<number | null>(null);
  const isInitialLoadRef = useRef(true);

  const fetchJournal = useCallback(async (date: string) => {
    setIsLoading(true);
    setSaveStatus('idle');
    isInitialLoadRef.current = true;
    try {
      const result = await api.getDailyJournal(date);
      setJournalData(result);
      journalIdRef.current = result.journal.id;
      setPreMarketNotes(result.journal.pre_market_notes || '');
      setPostMarketNotes(result.journal.post_market_notes || '');
      setMood(result.journal.mood);
      setLessonsLearned(result.journal.lessons_learned || '');
    } catch {
      setJournalData(null);
      journalIdRef.current = null;
      setPreMarketNotes('');
      setPostMarketNotes('');
      setMood(null);
      setLessonsLearned('');
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isInitialLoadRef.current = false;
      }, 100);
    }
  }, []);

  useEffect(() => {
    fetchJournal(selectedDate);
  }, [selectedDate, fetchJournal]);

  const debouncedSave = useCallback(
    (data: Partial<DailyJournalEntry>) => {
      if (isInitialLoadRef.current) return;
      if (journalIdRef.current === null) return;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      setSaveStatus('saving');

      saveTimerRef.current = setTimeout(async () => {
        try {
          await api.updateDailyJournal(journalIdRef.current!, data);
          setSaveStatus('saved');
          setTimeout(() => setSaveStatus('idle'), 2000);
        } catch {
          setSaveStatus('idle');
        }
      }, 800);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const handlePreMarketChange = (text: string) => {
    setPreMarketNotes(text);
    debouncedSave({ pre_market_notes: text });
  };

  const handlePostMarketChange = (text: string) => {
    setPostMarketNotes(text);
    debouncedSave({ post_market_notes: text });
  };

  const handleMoodChange = (newMood: number) => {
    setMood(newMood);
    debouncedSave({ mood: newMood });
  };

  const handleLessonsChange = (text: string) => {
    setLessonsLearned(text);
    debouncedSave({ lessons_learned: text });
  };

  const handlePrevDay = () => {
    const d = new Date(selectedDate + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setSelectedDate(`${y}-${m}-${day}`);
  };

  const handleNextDay = () => {
    const d = new Date(selectedDate + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setSelectedDate(`${y}-${m}-${day}`);
  };

  const dayStats = journalData?.day_stats;
  const hasTrades = dayStats && dayStats.trade_count > 0;

  return (
    <ScrollView
      style={styles.subViewContainer}
      contentContainerStyle={styles.notebookContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Date selector */}
      <View style={styles.dateSelector}>
        <TouchableOpacity onPress={handlePrevDay} hitSlop={12} activeOpacity={0.6}>
          <Ionicons name="chevron-back" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7}>
          <Text style={styles.dateSelectorText}>
            {formatDateDisplay(selectedDate)}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleNextDay} hitSlop={12} activeOpacity={0.6}>
          <Ionicons name="chevron-forward" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Save indicator */}
      {saveStatus !== 'idle' && (
        <View style={styles.saveIndicator}>
          {saveStatus === 'saving' ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
          )}
          <Text
            style={[
              styles.saveIndicatorText,
              { color: saveStatus === 'saved' ? Colors.success : Colors.textMuted },
            ]}
          >
            {saveStatus === 'saving' ? Strings.loading : '\u0425\u0430\u0434\u0433\u0430\u043B\u0430\u0433\u0434\u043B\u0430\u0430'}
          </Text>
        </View>
      )}

      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <>
          {/* Day stats summary card */}
          {hasTrades && (
            <Card>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>{Strings.totalPnL}</Text>
                  <Text
                    style={[
                      styles.statValue,
                      { color: dayStats.pnl >= 0 ? Colors.success : Colors.danger },
                    ]}
                  >
                    {formatPnl(dayStats.pnl)}
                  </Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>{Strings.trades}</Text>
                  <Text style={styles.statValue}>{dayStats.trade_count}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>{Strings.wins}/{Strings.losses}</Text>
                  <Text style={styles.statValue}>
                    <Text style={{ color: Colors.success }}>{dayStats.wins}</Text>
                    {' / '}
                    <Text style={{ color: Colors.danger }}>{dayStats.losses}</Text>
                  </Text>
                </View>
              </View>
            </Card>
          )}

          {/* Pre-market notes */}
          <View style={styles.editorSection}>
            <JournalEditor
              label={Strings.preMarketNotes}
              value={preMarketNotes}
              onChangeText={handlePreMarketChange}
              placeholder={`${Strings.preMarketNotes}...`}
              minHeight={100}
            />
          </View>

          {/* Post-market notes */}
          <View style={styles.editorSection}>
            <JournalEditor
              label={Strings.postMarketNotes}
              value={postMarketNotes}
              onChangeText={handlePostMarketChange}
              placeholder={`${Strings.postMarketNotes}...`}
              minHeight={100}
            />
          </View>

          {/* Mood selector */}
          <View style={styles.editorSection}>
            <Text style={styles.sectionLabel}>{Strings.mood}</Text>
            <MoodSelector value={mood} onChange={handleMoodChange} />
          </View>

          {/* Lessons learned */}
          <View style={styles.editorSection}>
            <JournalEditor
              label={Strings.lessonsLearned}
              value={lessonsLearned}
              onChangeText={handleLessonsChange}
              placeholder={`${Strings.lessonsLearned}...`}
              minHeight={100}
            />
          </View>

          <View style={{ height: 40 }} />
        </>
      )}
    </ScrollView>
  );
}

// ── Main Journal Screen ────────────────────────────────────

export default function JournalScreen() {
  const [selectedTab, setSelectedTab] = useState(0);
  const [notebookDate, setNotebookDate] = useState(getTodayString);

  const handleSelectDate = (date: string) => {
    setNotebookDate(date);
    setSelectedTab(2);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{Strings.journal}</Text>
      </View>

      <View style={styles.segmentWrapper}>
        <SegmentedControl
          options={SEGMENT_OPTIONS}
          selectedIndex={selectedTab}
          onSelect={setSelectedTab}
        />
      </View>

      {selectedTab === 0 && <DayView onSelectDate={handleSelectDate} />}
      {selectedTab === 1 && <TradeView />}
      {selectedTab === 2 && <NotebookView initialDate={notebookDate} />}
    </SafeAreaView>
  );
}

// ── Styles ─────────────────────────────────────────────────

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
    color: Colors.primary,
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

  // Month navigation
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: Spacing.lg,
    paddingHorizontal: 20,
  },
  monthLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textMain,
    minWidth: 130,
    textAlign: 'center',
    letterSpacing: 0.3,
  },

  // Day row
  dayRow: {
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
  dayRowLeft: {
    gap: 5,
  },
  dayRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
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
  dayMood: {
    fontSize: 22,
  },

  // Import button
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 14,
    marginHorizontal: 20,
    marginBottom: Spacing.lg,
    ...Shadows.cardGlow(Colors.primary),
  },
  importBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000',
  },

  // Notebook
  notebookContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: Spacing.lg,
  },
  dateSelectorText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textMain,
    letterSpacing: 0.3,
  },

  // Save indicator
  saveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: Spacing.sm,
  },
  saveIndicatorText: {
    fontSize: 12,
    fontWeight: '600',
  },

  // Day stats
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: Colors.glassBorderHover,
  },

  // Editor sections
  editorSection: {
    marginTop: 20,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    letterSpacing: 0.3,
  },
});
