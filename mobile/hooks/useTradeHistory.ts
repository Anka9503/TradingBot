import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import { Config } from '../constants/config';
import type { Trade, TradeStats } from '../types/api';

export function useTradeHistory() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [stats, setStats] = useState<TradeStats | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchTrades = useCallback(async () => {
    try {
      const result = await api.getBotTrades();
      setTrades(result.trades || []);
      setStats(result.stats || null);
    } catch {
      // silently fail
    }
  }, []);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchTrades();
    setIsRefreshing(false);
  }, [fetchTrades]);

  useEffect(() => {
    fetchTrades();
    intervalRef.current = setInterval(fetchTrades, Config.TRADES_POLL_INTERVAL);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchTrades]);

  return { trades, stats, isRefreshing, refresh };
}
