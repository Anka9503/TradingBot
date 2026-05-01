import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadows } from '../../constants/colors';
import { Strings } from '../../constants/strings';
import { api } from '../../services/api';
import type { ChatMessage, ImportedTrade } from '../../types/api';

// ── Quick Action Definitions ──────────────────────────────

interface QuickAction {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  prompt: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    label: Strings.analyzeMyTrades,
    icon: 'sparkles',
    prompt:
      'Миний сүүлийн арилжааны гүйцэтгэлийг шинжилж, сул болон хүчтэй талуудыг тодорхойлж өгнө үү.',
  },
  {
    label: Strings.findPatterns,
    icon: 'search',
    prompt:
      'Миний арилжааны хэв маягийг шинжилж, давтагддаг алдаа болон сайн зуршлуудыг олж өгнө үү.',
  },
  {
    label: Strings.todayReview,
    icon: 'today',
    prompt:
      'Өнөөдрийн арилжааны дүгнэлт хийж, юу сайн юу муу болсныг тайлбарлаж өгнө үү.',
  },
  {
    label: 'Зөвлөгөө',
    icon: 'bulb',
    prompt:
      'Миний арилжааны статистик дээр үндэслэн risk management, position sizing, entry/exit стратегийн зөвлөгөө өгнө үү.',
  },
];

// ── Chat Bubble ───────────────────────────────────────────

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';

  return (
    <View
      style={[
        styles.bubbleContainer,
        isUser ? styles.userContainer : styles.assistantContainer,
      ]}
    >
      {!isUser && <Text style={styles.assistantLabel}>{Strings.aiCoach}</Text>}
      <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
        <Text style={[styles.bubbleText, isUser ? styles.userText : styles.assistantText]}>
          {message.content}
        </Text>
      </View>
    </View>
  );
}

// ── Typing Indicator ──────────────────────────────────────

function TypingIndicator() {
  return (
    <View style={[styles.bubbleContainer, styles.assistantContainer]}>
      <Text style={styles.assistantLabel}>{Strings.aiCoach}</Text>
      <View style={[styles.bubble, styles.assistantBubble, styles.typingBubble]}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={styles.typingText}>Бодож байна...</Text>
      </View>
    </View>
  );
}

// ── Quick Action Button ───────────────────────────────────

function QuickActionButton({
  action,
  onPress,
  disabled,
}: {
  action: QuickAction;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <TouchableOpacity
      style={styles.quickActionBtn}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={disabled}
    >
      <Ionicons name={action.icon} size={22} color={Colors.primary} />
      <Text style={styles.quickActionText} numberOfLines={2}>
        {action.label}
      </Text>
    </TouchableOpacity>
  );
}

// ── Recent Trade Card (for analysis) ──────────────────────

function RecentTradeCard({
  trade,
  onAnalyze,
  disabled,
}: {
  trade: ImportedTrade;
  onAnalyze: (trade: ImportedTrade) => void;
  disabled: boolean;
}) {
  const isWin = (trade.profit ?? 0) > 0;
  const pnl = trade.profit ?? 0;

  return (
    <TouchableOpacity
      style={styles.tradeCard}
      onPress={() => onAnalyze(trade)}
      activeOpacity={0.7}
      disabled={disabled}
    >
      <View style={styles.tradeCardTop}>
        <View style={[styles.typeBadge, { backgroundColor: trade.type === 'BUY' ? '#22c55e22' : '#ef444422' }]}>
          <Text style={[styles.typeText, { color: trade.type === 'BUY' ? '#22c55e' : '#ef4444' }]}>
            {trade.type}
          </Text>
        </View>
        <Text style={styles.tradeSymbol}>{trade.symbol}</Text>
        <Text style={[styles.tradePnl, { color: isWin ? '#22c55e' : '#ef4444' }]}>
          {isWin ? '+' : ''}{pnl.toFixed(2)}
        </Text>
      </View>
      <View style={styles.tradeCardBottom}>
        <Ionicons name="sparkles" size={14} color={Colors.primary} />
        <Text style={styles.analyzeLabel}>AI шинжилгээ</Text>
      </View>
    </TouchableOpacity>
  );
}

// ── Main AI Coach Screen ──────────────────────────────────

export default function AICoachScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [recentTrades, setRecentTrades] = useState<ImportedTrade[]>([]);
  const listRef = useRef<FlatList>(null);

  // Fetch recent trades for the "analyze" feature
  useEffect(() => {
    (async () => {
      try {
        const res = await api.getTradesList({ limit: 5, status: 'closed' });
        setRecentTrades(res.trades || []);
      } catch {
        // silent
      }
    })();
  }, []);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isLoading) return;

      const userMessage: ChatMessage = { role: 'user', content: text.trim() };
      const updatedMessages = [...messages, userMessage];
      setMessages(updatedMessages);
      setIsLoading(true);

      try {
        const history = updatedMessages.map((m) => ({
          role: m.role,
          content: m.content,
        }));
        const response = await api.sendChat(text.trim(), history);
        const assistantMessage: ChatMessage = {
          role: 'assistant',
          content: response.response,
        };
        setMessages((prev) => [...prev, assistantMessage]);
      } catch {
        const errorMessage: ChatMessage = {
          role: 'assistant',
          content: Strings.chatError,
        };
        setMessages((prev) => [...prev, errorMessage]);
      } finally {
        setIsLoading(false);
      }
    },
    [messages, isLoading],
  );

  const handleAnalyzeTrade = useCallback(
    async (trade: ImportedTrade) => {
      if (isLoading) return;

      const userMessage: ChatMessage = {
        role: 'user',
        content: `${trade.symbol} ${trade.type} арилжааг шинжилнэ үү (Trade #${trade.id})`,
      };
      setMessages((prev) => [...prev, userMessage]);
      setIsLoading(true);

      try {
        const response = await api.analyzeTrade(trade.id);
        const assistantMessage: ChatMessage = {
          role: 'assistant',
          content: response.response,
        };
        setMessages((prev) => [...prev, assistantMessage]);
      } catch {
        const errorMessage: ChatMessage = {
          role: 'assistant',
          content: Strings.chatError,
        };
        setMessages((prev) => [...prev, errorMessage]);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading],
  );

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text || isLoading) return;
    setInput('');
    sendMessage(text);
  }, [input, isLoading, sendMessage]);

  const handleQuickAction = useCallback(
    (action: QuickAction) => {
      if (isLoading) return;
      sendMessage(action.prompt);
    },
    [isLoading, sendMessage],
  );

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages.length, isLoading]);

  const renderItem = useCallback(
    ({ item }: { item: ChatMessage }) => <ChatBubble message={item} />,
    [],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{Strings.aiCoach}</Text>
          <Text style={styles.headerSubtitle}>Таны арилжааны AI зөвлөх</Text>
        </View>

        {/* Quick Actions */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickActionsScroll}
          style={styles.quickActionsWrapper}
        >
          {QUICK_ACTIONS.map((action, index) => (
            <QuickActionButton
              key={index}
              action={action}
              onPress={() => handleQuickAction(action)}
              disabled={isLoading}
            />
          ))}
        </ScrollView>

        {/* Recent Trades for Analysis */}
        {recentTrades.length > 0 && messages.length === 0 && (
          <View style={styles.recentSection}>
            <Text style={styles.recentTitle}>Арилжаа шинжлүүлэх</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentScroll}>
              {recentTrades.map((t) => (
                <RecentTradeCard key={t.id} trade={t} onAnalyze={handleAnalyzeTrade} disabled={isLoading} />
              ))}
            </ScrollView>
          </View>
        )}

        {/* Messages */}
        <FlatList
          ref={listRef}
          data={messages}
          renderItem={renderItem}
          keyExtractor={(_, i) => String(i)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={isLoading ? <TypingIndicator /> : null}
          ListEmptyComponent={
            recentTrades.length === 0 ? (
              <View style={styles.emptyChat}>
                <Ionicons name="sparkles-outline" size={48} color={Colors.textMuted} />
                <Text style={styles.emptyChatText}>
                  AI зөвлөхөөс арилжааны талаар асуух эсвэл дээрх товчлуураас сонгоно уу
                </Text>
              </View>
            ) : null
          }
        />

        {/* Input */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={Strings.askAI}
            placeholderTextColor={Colors.textMuted}
            multiline
            maxLength={2000}
            blurOnSubmit={false}
            returnKeyType="default"
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              (!input.trim() || isLoading) && styles.sendDisabled,
            ]}
            onPress={handleSend}
            disabled={!input.trim() || isLoading}
          >
            <Ionicons name="send" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgDark,
  },
  container: {
    flex: 1,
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
  headerSubtitle: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  // Quick Actions
  quickActionsWrapper: {
    maxHeight: 90,
    marginBottom: Spacing.md,
  },
  quickActionsScroll: {
    paddingHorizontal: 20,
    gap: 10,
  },
  quickActionBtn: {
    width: 105,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glowBorderViolet,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.cardDefault,
  },
  quickActionText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 14,
    letterSpacing: 0.3,
  },

  // Recent trades
  recentSection: {
    paddingBottom: Spacing.md,
  },
  recentTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    paddingHorizontal: 20,
    marginBottom: 10,
    letterSpacing: 0.3,
  },
  recentScroll: {
    paddingHorizontal: 20,
    gap: 10,
  },
  tradeCard: {
    width: 150,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: 14,
    gap: 10,
    ...Shadows.cardDefault,
  },
  tradeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  typeBadge: {
    borderRadius: Radius.full,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  typeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tradeSymbol: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textMain,
    flex: 1,
    letterSpacing: -0.3,
  },
  tradePnl: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  tradeCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  analyzeLabel: {
    fontSize: 10,
    color: Colors.accent,
    fontWeight: '700',
  },

  // Messages list
  listContent: {
    padding: 20,
    gap: Spacing.lg,
    flexGrow: 1,
  },
  emptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
    gap: 14,
  },
  emptyChatText: {
    color: Colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 40,
    lineHeight: 22,
  },

  // Bubbles
  bubbleContainer: {
    maxWidth: '85%',
  },
  userContainer: {
    alignSelf: 'flex-end',
  },
  assistantContainer: {
    alignSelf: 'flex-start',
  },
  assistantLabel: {
    color: Colors.accent,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  bubble: {
    borderRadius: Radius.xl,
    padding: 16,
  },
  userBubble: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 6,
    ...Shadows.cardGlow(Colors.primary),
  },
  assistantBubble: {
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.glowBorderViolet,
    borderBottomLeftRadius: 6,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 22,
  },
  userText: {
    color: '#000',
    fontWeight: '500',
  },
  assistantText: {
    color: Colors.textMain,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  typingText: {
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '500',
  },

  // Input
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.glassBorder,
    gap: 10,
    backgroundColor: Colors.bgSurface,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    color: Colors.textMain,
    fontSize: 14,
    padding: 14,
    maxHeight: 100,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.cardGlow(Colors.primary),
  },
  sendDisabled: {
    opacity: 0.3,
  },
});
