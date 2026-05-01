import { useState, useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import { api } from '../services/api';
import { Config } from '../constants/config';
import type { DashboardData } from '../types/api';

// Empty dashboard data for users without MT5 configured
const EMPTY_DASHBOARD: DashboardData = {
  status: {
    is_running: false,
    symbols: [],
    symbol: '',
    last_signal: { action: 'WAIT', confidence: 0 },
    live_price: {},
  },
  account: { equity: 0, balance: 0 },
  positions: [],
  candles: [],
  logs: [],
  pending_signals: {},
  risk_guard: {
    is_locked: false,
    peak_balance: 0,
    daily_start_balance: 0,
    consecutive_losses: 0,
    lock_reason: '',
    cooldown_until: null,
    max_daily_loss_pct: 0,
    max_drawdown_pct: 0,
    max_consecutive_losses: 0,
  },
  trade_mode: 'MANUAL',
};

export function useDashboardData(mt5Configured: boolean = true) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('');
  const prevPendingCount = useRef(0);
  const onNewSignalRef = useRef<((signal: { symbol: string; action: string; confidence: number }) => void) | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async () => {
    // MT5 тохиргоогүй бол хоосон data харуулах
    if (!mt5Configured) {
      setData(EMPTY_DASHBOARD);
      setIsConnected(false);
      return;
    }

    try {
      // Хэрэглэгчийн өөрийн MT5 account data авах
      const [dashResult, userAccountResult] = await Promise.allSettled([
        api.getDashboardData(selectedSymbol || undefined),
        api.mt5AccountData(),
      ]);

      let result: DashboardData;

      if (dashResult.status === 'fulfilled') {
        result = dashResult.value;
      } else {
        result = { ...EMPTY_DASHBOARD };
      }

      // Хэрэглэгчийн MT5 account data-р override хийх
      if (userAccountResult.status === 'fulfilled' && userAccountResult.value?.configured) {
        const userAccount = userAccountResult.value;
        result = {
          ...result,
          account: {
            ...result.account,
            balance: userAccount.account?.balance ?? result.account?.balance ?? 0,
            equity: userAccount.account?.equity ?? result.account?.equity ?? 0,
            unrealizedProfit: userAccount.account?.unrealizedProfit ?? 0,
            margin: userAccount.account?.margin ?? 0,
            freeMargin: userAccount.account?.freeMargin ?? 0,
          },
          positions: userAccount.positions?.length > 0
            ? userAccount.positions
            : result.positions || [],
        };
      }

      setData(result);
      setIsConnected(true);
      setLastUpdate(new Date());

      if (!selectedSymbol && result.status?.symbols?.length > 0) {
        setSelectedSymbol(result.status.symbols[0]);
      }

      const newPendingCount = Object.keys(result.pending_signals || {}).length;
      if (newPendingCount > prevPendingCount.current && prevPendingCount.current >= 0) {
        const signals = Object.values(result.pending_signals || {});
        if (signals.length > 0 && onNewSignalRef.current) {
          const sig = signals[0];
          onNewSignalRef.current({
            symbol: sig.symbol,
            action: sig.action,
            confidence: sig.confidence,
          });
        }
      }
      prevPendingCount.current = newPendingCount;
    } catch {
      setIsConnected(false);
    }
  }, [selectedSymbol, mt5Configured]);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchData();
    setIsRefreshing(false);
  }, [fetchData]);

  useEffect(() => {
    fetchData();

    // MT5 тохиргоогүй бол polling хийхгүй
    if (mt5Configured) {
      intervalRef.current = setInterval(fetchData, Config.DASHBOARD_POLL_INTERVAL);
    }

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && mt5Configured) {
        fetchData();
        if (!intervalRef.current) {
          intervalRef.current = setInterval(fetchData, Config.DASHBOARD_POLL_INTERVAL);
        }
      } else {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      }
    });

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      sub.remove();
    };
  }, [fetchData, mt5Configured]);

  return {
    data,
    isConnected,
    lastUpdate,
    isRefreshing,
    refresh,
    selectedSymbol,
    setSelectedSymbol,
    onNewSignalRef,
  };
}
