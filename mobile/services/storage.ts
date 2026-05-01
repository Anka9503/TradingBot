import AsyncStorage from '@react-native-async-storage/async-storage';
import { Config } from '../constants/config';

const KEYS = {
  API_URL: 'api_url',
  SOUND_ENABLED: 'sound_enabled',
  NOTIFICATIONS_ENABLED: 'notifications_enabled',
  VIBRATION_ENABLED: 'vibration_enabled',
  AUTH_TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
  USER_PROFILE: 'user_profile',
} as const;

export async function getApiUrl(): Promise<string> {
  const url = await AsyncStorage.getItem(KEYS.API_URL);
  return url || Config.DEFAULT_API_URL;
}

export async function setApiUrl(url: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.API_URL, url);
}

export async function getSoundEnabled(): Promise<boolean> {
  const val = await AsyncStorage.getItem(KEYS.SOUND_ENABLED);
  return val !== 'false';
}

export async function setSoundEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.SOUND_ENABLED, String(enabled));
}

export async function getNotificationsEnabled(): Promise<boolean> {
  const val = await AsyncStorage.getItem(KEYS.NOTIFICATIONS_ENABLED);
  return val !== 'false';
}

export async function setNotificationsEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.NOTIFICATIONS_ENABLED, String(enabled));
}

export async function getVibrationEnabled(): Promise<boolean> {
  const val = await AsyncStorage.getItem(KEYS.VIBRATION_ENABLED);
  return val !== 'false';
}

export async function setVibrationEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.VIBRATION_ENABLED, String(enabled));
}

// ── Auth Storage ───────────────────────────────────────

export async function getAuthToken(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.AUTH_TOKEN);
}

export async function setAuthToken(token: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.AUTH_TOKEN, token);
}

export async function getRefreshToken(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.REFRESH_TOKEN);
}

export async function setRefreshToken(token: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.REFRESH_TOKEN, token);
}

export async function getUserProfile(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.USER_PROFILE);
}

export async function setUserProfile(profile: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.USER_PROFILE, profile);
}

export async function clearAuth(): Promise<void> {
  await AsyncStorage.multiRemove([
    KEYS.AUTH_TOKEN,
    KEYS.REFRESH_TOKEN,
    KEYS.USER_PROFILE,
  ]);
}
