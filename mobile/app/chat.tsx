import React, { useState, useRef, useEffect } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius } from '../constants/colors';
import { Strings } from '../constants/strings';
import { Button } from '../components/ui/Button';
import { useChat } from '../hooks/useChat';
import type { ChatMessage, CodeChange } from '../types/api';

function ChatBubble({
  message,
  onApply,
  applyStatus,
}: {
  message: ChatMessage;
  onApply?: (change: CodeChange, key: string) => void;
  applyStatus?: Record<string, 'loading' | 'success' | 'error'>;
}) {
  const isUser = message.role === 'user';

  return (
    <View style={[styles.bubbleContainer, isUser ? styles.userContainer : styles.assistantContainer]}>
      {!isUser && (
        <Text style={styles.assistantLabel}>Claude</Text>
      )}
      <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
        <Text style={[styles.bubbleText, isUser ? styles.userText : styles.assistantText]}>
          {message.content}
        </Text>
      </View>

      {/* Code Changes */}
      {message.codeChanges?.map((change, i) => {
        const key = `${message.content.slice(0, 20)}_${i}`;
        const status = applyStatus?.[key];
        return (
          <View key={i} style={styles.codeChangeCard}>
            <Text style={styles.codeChangeDesc}>{change.description}</Text>
            <Text style={styles.codeChangeFile}>{change.file}</Text>
            <View style={styles.codeChangeActions}>
              {status === 'success' ? (
                <View style={styles.statusRow}>
                  <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                  <Text style={[styles.statusText, { color: Colors.success }]}>Applied</Text>
                </View>
              ) : status === 'error' ? (
                <View style={styles.statusRow}>
                  <Ionicons name="close-circle" size={16} color={Colors.danger} />
                  <Text style={[styles.statusText, { color: Colors.danger }]}>Failed</Text>
                </View>
              ) : (
                <Button
                  title={Strings.apply}
                  onPress={() => onApply?.(change, key)}
                  size="sm"
                  loading={status === 'loading'}
                />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function TypingIndicator() {
  return (
    <View style={[styles.bubbleContainer, styles.assistantContainer]}>
      <Text style={styles.assistantLabel}>Claude</Text>
      <View style={[styles.bubble, styles.assistantBubble, styles.typingBubble]}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={styles.typingText}>Бодож байна...</Text>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const router = useRouter();
  const { messages, sendMessage, applyChange, isLoading, applyStatus } = useChat();
  const [input, setInput] = useState('');
  const listRef = useRef<FlatList>(null);

  const handleSend = () => {
    const text = input.trim();
    if (!text || isLoading) return;
    setInput('');
    sendMessage(text);
  };

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages.length, isLoading]);

  const renderItem = ({ item }: { item: ChatMessage }) => (
    <ChatBubble
      message={item}
      onApply={applyChange}
      applyStatus={applyStatus}
    />
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={Colors.textMain} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{Strings.aiAssistant}</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Messages */}
        <FlatList
          ref={listRef}
          data={messages}
          renderItem={renderItem}
          keyExtractor={(_, i) => String(i)}
          contentContainerStyle={styles.listContent}
          ListFooterComponent={isLoading ? <TypingIndicator /> : null}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Ionicons name="chatbubbles-outline" size={48} color={Colors.textMuted} />
              <Text style={styles.emptyChatText}>
                Trading bot-тай холбоотой асуултаа бичнэ үү
              </Text>
            </View>
          }
        />

        {/* Input */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={Strings.askQuestion}
            placeholderTextColor={Colors.textMuted}
            multiline
            maxLength={2000}
            blurOnSubmit={false}
            returnKeyType="default"
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!input.trim() || isLoading) && styles.sendDisabled]}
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

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgDark,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.glassBorder,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textMain,
  },
  listContent: {
    padding: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  emptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
    gap: 12,
  },
  emptyChatText: {
    color: Colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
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
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
    marginLeft: 4,
  },
  bubble: {
    borderRadius: Radius.lg,
    padding: 14,
  },
  userBubble: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  userText: {
    color: '#fff',
  },
  assistantText: {
    color: Colors.textMain,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typingText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  codeChangeCard: {
    marginTop: 8,
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.primary,
    padding: 12,
  },
  codeChangeDesc: {
    color: Colors.textMain,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  codeChangeFile: {
    color: Colors.textMuted,
    fontSize: 12,
    fontFamily: 'monospace',
    marginBottom: 8,
  },
  codeChangeActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.glassBorder,
    gap: 10,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    color: Colors.textMain,
    fontSize: 14,
    padding: 12,
    maxHeight: 100,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    opacity: 0.4,
  },
});
