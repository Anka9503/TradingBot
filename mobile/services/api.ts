import { Config } from '../constants/config';
import type {
  DashboardData,
  TradesResponse,
  ChatMessage,
  ChatResponse,
  CodeChange,
  HealthResponse,
  LoginRequest,
  RegisterRequest,
  AuthResponse,
  UserProfile,
  MT5SetupRequest,
  MT5StatusResponse,
  ImportTradesResponse,
  TradesListResponse,
  ImportedTrade,
  PerformanceStats,
  DailyPnL,
  DailyJournalEntry,
  JournalDayResponse,
  JournalDay,
  PerformanceReport,
  CalendarResponse,
  AnkaScore,
  AnalyzeTradeResponse,
} from '../types/api';

class ApiClient {
  private baseUrl: string = Config.DEFAULT_API_URL;
  private static token: string | null = null;

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  static setToken(token: string | null) {
    ApiClient.token = token;
  }

  static getToken(): string | null {
    return ApiClient.token;
  }

  private async request<T>(path: string, options?: RequestInit & { timeoutMs?: number }): Promise<T> {
    const controller = new AbortController();
    const timeoutMs = options?.timeoutMs ?? Config.FETCH_TIMEOUT;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Bypass-Tunnel-Reminder': 'true',
      ...(options?.headers as Record<string, string>),
    };

    if (ApiClient.token) {
      headers['Authorization'] = `Bearer ${ApiClient.token}`;
    }

    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        signal: controller.signal,
        headers,
      });
      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}));
        const error = new Error(
          (errorBody as { detail?: string }).detail || `HTTP ${res.status}`,
        );
        (error as Error & { status: number }).status = res.status;
        throw error;
      }
      return await res.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  async getDashboardData(symbol?: string): Promise<DashboardData> {
    const query = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
    return this.request<DashboardData>(`/dashboard_data${query}`);
  }

  async getBotTrades(): Promise<TradesResponse> {
    return this.request<TradesResponse>('/bot/trades');
  }

  async approveSignal(symbol: string): Promise<{ success: boolean }> {
    return this.request(`/approve/${encodeURIComponent(symbol)}`, {
      method: 'POST',
    });
  }

  async rejectSignal(symbol: string): Promise<{ success: boolean }> {
    return this.request(`/reject/${encodeURIComponent(symbol)}`, {
      method: 'POST',
    });
  }

  async setTradeMode(mode: 'AUTO' | 'MANUAL'): Promise<{ success: boolean; mode: string }> {
    return this.request('/trade_mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
  }

  async sendChat(message: string, history: ChatMessage[]): Promise<ChatResponse> {
    return this.request('/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    });
  }

  async applyChatChanges(changes: CodeChange[]): Promise<{ results: { file: string; success: boolean; error?: string }[] }> {
    return this.request('/chat/apply', {
      method: 'POST',
      body: JSON.stringify({ changes }),
    });
  }

  async analyzeTrade(tradeId: number, question?: string): Promise<AnalyzeTradeResponse> {
    return this.request('/chat/analyze-trade', {
      method: 'POST',
      body: JSON.stringify({ trade_id: tradeId, question }),
    });
  }

  async checkHealth(): Promise<HealthResponse> {
    return this.request('/health');
  }

  // ── Auth Endpoints ─────────────────────────────────────

  async authLogin(data: LoginRequest): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async authRegister(data: RegisterRequest): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async authRefresh(refreshToken: string): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  }

  async authMe(): Promise<UserProfile> {
    return this.request<UserProfile>('/auth/me');
  }

  async mt5Setup(data: MT5SetupRequest): Promise<any> {
    return this.request<any>('/mt5/setup', {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: Config.FETCH_TIMEOUT_LONG,
    });
  }

  async mt5Status(): Promise<MT5StatusResponse> {
    return this.request<MT5StatusResponse>('/mt5/status');
  }

  async mt5AccountData(): Promise<any> {
    return this.request<any>('/mt5/account_data', { timeoutMs: Config.FETCH_TIMEOUT_LONG });
  }

  // ── Anka Platform: Trades ─────────────────────────────

  async importTrades(startDate?: string, endDate?: string): Promise<ImportTradesResponse> {
    return this.request<ImportTradesResponse>('/trades/import', {
      method: 'POST',
      body: JSON.stringify({ start_date: startDate, end_date: endDate }),
      timeoutMs: Config.FETCH_TIMEOUT_LONG,
    });
  }

  async getTradesList(params?: {
    start_date?: string;
    end_date?: string;
    symbol?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<TradesListResponse> {
    const query = new URLSearchParams();
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);
    if (params?.symbol) query.set('symbol', params.symbol);
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<TradesListResponse>(`/trades/${qs ? '?' + qs : ''}`);
  }

  async getTradeDetail(id: number): Promise<ImportedTrade> {
    return this.request<ImportedTrade>(`/trades/${id}`);
  }

  async updateTradeNotes(id: number, notes: string): Promise<any> {
    return this.request(`/trades/${id}/notes`, {
      method: 'PUT',
      body: JSON.stringify({ notes }),
    });
  }

  async updateTradeTags(id: number, tags: string[]): Promise<any> {
    return this.request(`/trades/${id}/tags`, {
      method: 'PUT',
      body: JSON.stringify({ tags }),
    });
  }

  async getTradeStats(startDate?: string, endDate?: string): Promise<PerformanceStats> {
    const query = new URLSearchParams();
    if (startDate) query.set('start_date', startDate);
    if (endDate) query.set('end_date', endDate);
    const qs = query.toString();
    return this.request<PerformanceStats>(`/trades/stats/overview${qs ? '?' + qs : ''}`);
  }

  async getDailyStats(startDate?: string, endDate?: string): Promise<DailyPnL[]> {
    const query = new URLSearchParams();
    if (startDate) query.set('start_date', startDate);
    if (endDate) query.set('end_date', endDate);
    const qs = query.toString();
    return this.request<DailyPnL[]>(`/trades/stats/daily${qs ? '?' + qs : ''}`);
  }

  // ── Anka Platform: Journal ────────────────────────────

  async getDailyJournal(date: string): Promise<JournalDayResponse> {
    return this.request<JournalDayResponse>(`/journal/daily?date=${date}`);
  }

  async updateDailyJournal(id: number, data: Partial<DailyJournalEntry>): Promise<any> {
    return this.request(`/journal/daily/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async getJournalDays(month: string): Promise<JournalDay[]> {
    return this.request<JournalDay[]>(`/journal/days?month=${month}`);
  }

  // ── Anka Platform: Reports ────────────────────────────

  async getPerformanceReport(startDate?: string, endDate?: string): Promise<PerformanceReport> {
    const query = new URLSearchParams();
    if (startDate) query.set('start_date', startDate);
    if (endDate) query.set('end_date', endDate);
    const qs = query.toString();
    return this.request<PerformanceReport>(`/reports/performance${qs ? '?' + qs : ''}`);
  }

  async getCalendarPnL(year: number, month: number): Promise<CalendarResponse> {
    return this.request<CalendarResponse>(`/reports/calendar?year=${year}&month=${month}`);
  }

  async getAnkaScore(): Promise<AnkaScore> {
    return this.request<AnkaScore>('/reports/anka-score');
  }
}

export { ApiClient };
export const api = new ApiClient();
