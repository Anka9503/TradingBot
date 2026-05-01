import { Platform } from 'react-native';

// Web дээр гаднаас хандаж байвал tunnel URL ашиглана
function getApiUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      // Гаднаас хандаж байна → tunnel API ашиглах
      return 'https://charter-fifty-curve-shows.trycloudflare.com';
    }
  }
  return 'http://localhost:8000';
}

export const Config = {
  DEFAULT_API_URL: getApiUrl(),
  DASHBOARD_POLL_INTERVAL: 3000,
  TRADES_POLL_INTERVAL: 10000,
  MAX_CANDLES_DISPLAY: 40,
  MAX_LOGS_DISPLAY: 50,
  FETCH_TIMEOUT: 15000,
  FETCH_TIMEOUT_LONG: 120000,  // MT5 холболт зэрэг удаан request-д
} as const;
