export interface DashboardData {
  status: BotStatus;
  account: AccountData;
  positions: Position[];
  candles: Candle[];
  logs: LogEntry[];
  pending_signals: Record<string, PendingSignal>;
  risk_guard: RiskGuardStatus;
  trade_mode: 'AUTO' | 'MANUAL';
}

export interface BotStatus {
  is_running: boolean;
  symbols: string[];
  symbol: string;
  last_signal: Signal;
  live_price: LivePrice;
}

export interface Signal {
  action: 'BUY' | 'SELL' | 'WAIT';
  confidence: number;
  reason?: string;
  time?: string;
}

export interface LivePrice {
  bid?: number;
  ask?: number;
  time?: string;
}

export interface AccountData {
  equity: number;
  balance: number;
  unrealizedProfit?: number;
  margin?: number;
  freeMargin?: number;
}

export interface Position {
  id: string;
  symbol: string;
  type: string;
  volume: number;
  openPrice: number;
  unrealizedProfit: number;
  stopLoss?: number;
  takeProfit?: number;
}

export interface Candle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  tickVolume?: number;
}

export interface LogEntry {
  time: string;
  message: string;
  level: string;
}

export interface PendingSignal {
  symbol: string;
  action: 'BUY' | 'SELL';
  lot: number;
  sl: number;
  tp: number;
  confidence: number;
  reason: string;
  time: string;
}

export interface RiskGuardStatus {
  peak_balance: number;
  daily_start_balance: number;
  consecutive_losses: number;
  is_locked: boolean;
  lock_reason: string;
  cooldown_until: string | null;
  max_daily_loss_pct: number;
  max_drawdown_pct: number;
  max_consecutive_losses: number;
}

export interface Trade {
  deal_id?: string;
  symbol: string;
  action: string;
  lot?: number;
  profit: number | null;
  reason: string;
  entry_price?: number;
  open_price?: number;
  close_price?: number;
  volume?: number;
  sl?: number;
  tp?: number;
  confidence?: number;
  saved_at: string;
  closed_at?: string;
}

export interface TradeStats {
  total_trades: number;
  closed_trades: number;
  wins: number;
  losses: number;
  win_rate: number;
  total_pnl: number;
  avg_win: number;
  avg_loss: number;
}

export interface TradesResponse {
  trades: Trade[];
  stats: TradeStats;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  codeChanges?: CodeChange[];
}

export interface CodeChange {
  description: string;
  file: string;
  old: string;
  new: string;
}

export interface ChatResponse {
  response: string;
  code_changes: CodeChange[];
}

export interface AnalyzeTradeResponse {
  response: string;
  trade_id: number;
}

export interface HealthResponse {
  status: string;
  bot_connected: boolean;
  timestamp: string;
}

// ── Auth Types ─────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: UserProfile;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  mt5_configured: boolean;
  created_at: string;
}

export interface MT5SetupRequest {
  login: string;
  password: string;
  server: string;
  platform?: string;
  meta_api_token?: string;
  meta_api_account_id?: string;
}

export interface MT5StatusResponse {
  configured: boolean;
  is_connected: boolean;
  login?: string;
  server_name?: string;
}

// ── Anka Platform Types ───────────────────────────────

export interface ImportedTrade {
  id: number;
  user_id: number;
  symbol: string;
  type: 'BUY' | 'SELL';
  volume: number;
  open_price: number | null;
  close_price: number | null;
  open_time: string | null;
  close_time: string | null;
  profit: number | null;
  swap: number;
  commission: number;
  notes: string | null;
  tags: string[];
  status: 'open' | 'closed' | 'win' | 'loss';
  mt5_deal_id: string | null;
  imported_from: string;
  created_at: string;
  trade_notes?: TradeNoteEntry[];
}

export interface TradeNoteEntry {
  id: number;
  trade_id: number;
  content: string;
  created_at: string;
}

export interface DailyJournalEntry {
  id: number;
  user_id: number;
  date: string;
  pre_market_notes: string | null;
  post_market_notes: string | null;
  mood: number | null;
  lessons_learned: string | null;
  rating: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface JournalDayResponse {
  journal: DailyJournalEntry;
  trades: ImportedTrade[];
  day_stats: {
    trade_count: number;
    pnl: number;
    wins: number;
    losses: number;
    win_rate: number;
  };
}

export interface JournalDay {
  date: string;
  has_journal: boolean;
  has_notes: boolean;
  trade_count: number;
  pnl: number;
  mood: number | null;
}

export interface PerformanceStats {
  net_pnl: number;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number;
  profit_factor: number;
  avg_win: number;
  avg_loss: number;
  largest_win: number;
  largest_loss: number;
  max_drawdown: number;
  recovery_factor?: number;
  consistency_score?: number;
  avg_holding_time_minutes?: number;
}

export interface DailyPnL {
  date: string;
  pnl: number;
  trade_count: number;
  wins: number;
  losses: number;
}

export interface AnkaScoreDimension {
  name: string;
  score: number;
  value: number;
}

export interface AnkaScore {
  overall: number;
  dimensions: AnkaScoreDimension[];
  total_trades: number;
  message?: string;
}

export interface CalendarPnLEntry {
  date: string;
  pnl: number;
  trade_count: number;
  wins: number;
  losses: number;
  win_rate: number;
}

export interface CalendarResponse {
  days: CalendarPnLEntry[];
  summary: {
    month: string;
    total_pnl: number;
    total_trades: number;
    trading_days: number;
    win_rate: number;
  };
}

export interface PerformanceReport extends PerformanceStats {
  best_day: { date: string; pnl: number } | null;
  worst_day: { date: string; pnl: number } | null;
  by_symbol: SymbolBreakdown[];
  cumulative_pnl: { date: string; value: number }[];
}

export interface SymbolBreakdown {
  symbol: string;
  trades: number;
  pnl: number;
  wins: number;
  losses: number;
  win_rate: number;
}

export interface ImportTradesResponse {
  success: boolean;
  imported: number;
  skipped: number;
  total_deals: number;
}

export interface TradesListResponse {
  trades: ImportedTrade[];
  total: number;
  page: number;
  limit: number;
}
