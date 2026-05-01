import { useState, useCallback } from 'react';
import { api } from '../services/api';
import * as Haptics from 'expo-haptics';

export function useTradeActions(onComplete?: () => void) {
  const [isProcessing, setIsProcessing] = useState(false);

  const approve = useCallback(async (symbol: string) => {
    setIsProcessing(true);
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      await api.approveSignal(symbol);
      onComplete?.();
    } catch {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsProcessing(false);
    }
  }, [onComplete]);

  const reject = useCallback(async (symbol: string) => {
    setIsProcessing(true);
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await api.rejectSignal(symbol);
      onComplete?.();
    } catch {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsProcessing(false);
    }
  }, [onComplete]);

  const toggleMode = useCallback(async (currentMode: 'AUTO' | 'MANUAL') => {
    const newMode = currentMode === 'AUTO' ? 'MANUAL' : 'AUTO';
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      await api.setTradeMode(newMode);
      onComplete?.();
    } catch {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  }, [onComplete]);

  return { approve, reject, toggleMode, isProcessing };
}
