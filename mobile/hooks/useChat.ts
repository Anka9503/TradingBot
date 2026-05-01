import { useState, useCallback } from 'react';
import { api } from '../services/api';
import type { ChatMessage, CodeChange } from '../types/api';

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [applyStatus, setApplyStatus] = useState<Record<string, 'loading' | 'success' | 'error'>>({});

  const sendMessage = useCallback(async (text: string) => {
    const userMsg: ChatMessage = { role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const history = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const result = await api.sendChat(text, history);
      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: result.response,
        codeChanges: result.code_changes,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      const errorMsg: ChatMessage = {
        role: 'assistant',
        content: 'API холбогдож чадсангүй. Bot ажиллаж байгаа эсэхийг шалгана уу.',
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  }, [messages]);

  const applyChange = useCallback(async (change: CodeChange, key: string) => {
    setApplyStatus((prev) => ({ ...prev, [key]: 'loading' }));
    try {
      const result = await api.applyChatChanges([change]);
      const success = result.results?.[0]?.success;
      setApplyStatus((prev) => ({ ...prev, [key]: success ? 'success' : 'error' }));
    } catch {
      setApplyStatus((prev) => ({ ...prev, [key]: 'error' }));
    }
  }, []);

  return { messages, sendMessage, applyChange, isLoading, applyStatus };
}
