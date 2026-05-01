import React, { useState, useEffect, useCallback } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  StyleSheet,
  Switch,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius } from '../../constants/colors';
import { Strings } from '../../constants/strings';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Toggle } from '../../components/ui/Toggle';
import { PulsingDot } from '../../components/ui/PulsingDot';
import { useApiUrl } from '../../hooks/useApiUrl';
import { useDashboardData } from '../../hooks/useDashboardData';
import { useTradeActions } from '../../hooks/useTradeActions';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import {
  getSoundEnabled,
  setSoundEnabled,
  getNotificationsEnabled,
  setNotificationsEnabled,
  getVibrationEnabled,
  setVibrationEnabled,
} from '../../services/storage';
import { requestPermissions } from '../../services/notifications';

function SettingRow({
  label,
  value,
  onToggle,
}: {
  label: string;
  value: boolean;
  onToggle: (val: boolean) => void;
}) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.settingLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onToggle}
        trackColor={{ false: Colors.bgSurface, true: Colors.primary }}
        thumbColor="#fff"
      />
    </View>
  );
}

export default function SettingsScreen() {
  const { apiUrl, setApiUrl } = useApiUrl();
  const { data, isConnected, refresh } = useDashboardData();
  const { toggleMode } = useTradeActions(refresh);
  const { user, logout, mt5Configured } = useAuth();
  const [urlInput, setUrlInput] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'error' | null>(null);

  const [soundOn, setSoundOn] = useState(true);
  const [notifOn, setNotifOn] = useState(true);
  const [vibOn, setVibOn] = useState(true);

  const tradeMode = data?.trade_mode || 'MANUAL';
  const riskGuard = data?.risk_guard;

  useEffect(() => {
    setUrlInput(apiUrl);
    getSoundEnabled().then(setSoundOn);
    getNotificationsEnabled().then(setNotifOn);
    getVibrationEnabled().then(setVibOn);
  }, [apiUrl]);

  const handleTestConnection = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    try {
      api.setBaseUrl(urlInput);
      await api.checkHealth();
      setTestResult('success');
      await setApiUrl(urlInput);
    } catch {
      setTestResult('error');
    } finally {
      setTesting(false);
    }
  }, [urlInput, setApiUrl]);

  const handleNotifToggle = useCallback(async (val: boolean) => {
    if (val) {
      const granted = await requestPermissions();
      if (!granted) {
        Alert.alert('Permission', 'Notification permission denied');
        return;
      }
    }
    setNotifOn(val);
    await setNotificationsEnabled(val);
  }, []);

  const handleLogout = useCallback(() => {
    Alert.alert(Strings.logoutConfirmTitle, Strings.logoutConfirm, [
      { text: Strings.cancel, style: 'cancel' },
      {
        text: Strings.confirm,
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  }, [logout]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.screenTitle}>{Strings.settings}</Text>

        {/* User Profile */}
        {user && (
          <Card>
            <View style={styles.sectionHeader}>
              <Ionicons name="person-circle-outline" size={18} color={Colors.textSecondary} />
              <Text style={styles.sectionTitle}>{Strings.profile}</Text>
            </View>
            <View style={styles.profileRow}>
              <View style={styles.profileAvatar}>
                <Text style={styles.profileAvatarText}>
                  {user.name?.charAt(0)?.toUpperCase() || '?'}
                </Text>
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>{user.name}</Text>
                <Text style={styles.profileEmail}>{user.email}</Text>
              </View>
            </View>
          </Card>
        )}

        {/* MT5 Connection Status */}
        <Card>
          <View style={styles.sectionHeader}>
            <Ionicons name="bar-chart-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.sectionTitle}>{Strings.mt5ConnectionStatus}</Text>
            <View
              style={[
                styles.lockBadge,
                {
                  backgroundColor: mt5Configured
                    ? Colors.successGlow
                    : Colors.warningGlow,
                },
              ]}
            >
              <Text
                style={[
                  styles.lockText,
                  {
                    color: mt5Configured
                      ? Colors.success
                      : Colors.warning,
                  },
                ]}
              >
                {mt5Configured ? Strings.mt5Connected : Strings.mt5Disconnected}
              </Text>
            </View>
          </View>
          {!mt5Configured && (
            <Button
              title={Strings.mt5Setup}
              onPress={() => router.push('/mt5-setup')}
              size="sm"
              style={{ marginTop: 4 }}
            />
          )}
        </Card>

        {/* API Connection */}
        <Card>
          <View style={styles.sectionHeader}>
            <Ionicons name="link-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.sectionTitle}>{Strings.apiUrl}</Text>
          </View>
          <TextInput
            style={styles.urlInput}
            value={urlInput}
            onChangeText={setUrlInput}
            placeholder="http://192.168.1.x:8000"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <View style={styles.testRow}>
            <Button
              title={Strings.testConnection}
              onPress={handleTestConnection}
              loading={testing}
              size="sm"
              style={{ flex: 1 }}
            />
            <View style={styles.testStatus}>
              {testResult === 'success' && (
                <>
                  <PulsingDot color={Colors.success} />
                  <Text style={[styles.testText, { color: Colors.success }]}>
                    {Strings.connected}
                  </Text>
                </>
              )}
              {testResult === 'error' && (
                <>
                  <PulsingDot color={Colors.danger} />
                  <Text style={[styles.testText, { color: Colors.danger }]}>
                    {Strings.disconnected}
                  </Text>
                </>
              )}
            </View>
          </View>
        </Card>

        {/* Trade Mode */}
        <Card>
          <View style={styles.sectionHeader}>
            <Ionicons name="swap-horizontal-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.sectionTitle}>{Strings.tradeMode}</Text>
          </View>
          <Toggle
            options={[Strings.auto, Strings.manual]}
            selected={tradeMode === 'AUTO' ? 0 : 1}
            onSelect={() => toggleMode(tradeMode)}
            colors={[Colors.success, Colors.warning]}
          />
          <Text style={styles.modeDesc}>
            {tradeMode === 'AUTO' ? Strings.autoDesc : Strings.manualDesc}
          </Text>
        </Card>

        {/* Notifications */}
        <Card>
          <View style={styles.sectionHeader}>
            <Ionicons name="notifications-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.sectionTitle}>{Strings.notifications}</Text>
          </View>
          <SettingRow
            label={Strings.notifications}
            value={notifOn}
            onToggle={handleNotifToggle}
          />
          <SettingRow
            label={Strings.sound}
            value={soundOn}
            onToggle={(val) => { setSoundOn(val); setSoundEnabled(val); }}
          />
          <SettingRow
            label={Strings.vibration}
            value={vibOn}
            onToggle={(val) => { setVibOn(val); setVibrationEnabled(val); }}
          />
        </Card>

        {/* Risk Guard */}
        {riskGuard && (
          <Card highlight={riskGuard.is_locked ? 'danger' : undefined}>
            <View style={styles.sectionHeader}>
              <Ionicons name="shield-checkmark-outline" size={18} color={Colors.textSecondary} />
              <Text style={styles.sectionTitle}>{Strings.riskGuard}</Text>
              <View
                style={[
                  styles.lockBadge,
                  {
                    backgroundColor: riskGuard.is_locked
                      ? Colors.dangerGlow
                      : Colors.successGlow,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.lockText,
                    {
                      color: riskGuard.is_locked
                        ? Colors.danger
                        : Colors.success,
                    },
                  ]}
                >
                  {riskGuard.is_locked ? Strings.locked : Strings.unlocked}
                </Text>
              </View>
            </View>

            {riskGuard.is_locked && riskGuard.lock_reason && (
              <Text style={styles.lockReason}>{riskGuard.lock_reason}</Text>
            )}

            <View style={styles.riskGrid}>
              <View style={styles.riskItem}>
                <Text style={styles.riskLabel}>{Strings.consecutiveLosses}</Text>
                <Text style={styles.riskValue}>
                  {riskGuard.consecutive_losses} / {riskGuard.max_consecutive_losses}
                </Text>
              </View>
              <View style={styles.riskItem}>
                <Text style={styles.riskLabel}>{Strings.peakBalance}</Text>
                <Text style={styles.riskValue}>${riskGuard.peak_balance?.toFixed(2)}</Text>
              </View>
              <View style={styles.riskItem}>
                <Text style={styles.riskLabel}>{Strings.dailyStart}</Text>
                <Text style={styles.riskValue}>${riskGuard.daily_start_balance?.toFixed(2)}</Text>
              </View>
              <View style={styles.riskItem}>
                <Text style={styles.riskLabel}>Max Daily Loss</Text>
                <Text style={styles.riskValue}>{riskGuard.max_daily_loss_pct}%</Text>
              </View>
              <View style={styles.riskItem}>
                <Text style={styles.riskLabel}>Max Drawdown</Text>
                <Text style={styles.riskValue}>{riskGuard.max_drawdown_pct}%</Text>
              </View>
              {riskGuard.cooldown_until && (
                <View style={styles.riskItem}>
                  <Text style={styles.riskLabel}>{Strings.cooldownActive}</Text>
                  <Text style={[styles.riskValue, { color: Colors.warning }]}>
                    {new Date(riskGuard.cooldown_until).toLocaleTimeString()}
                  </Text>
                </View>
              )}
            </View>
          </Card>
        )}

        {/* About */}
        <Card>
          <View style={styles.sectionHeader}>
            <Ionicons name="information-circle-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.sectionTitle}>{Strings.about}</Text>
          </View>
          <Text style={styles.aboutText}>Anka AI Trading Bot</Text>
          <Text style={styles.aboutVersion}>{Strings.version} 1.0.0</Text>
        </Card>

        {/* Logout */}
        <Button
          title={Strings.logout}
          onPress={handleLogout}
          variant="danger"
          style={styles.logoutButton}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgDark,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: Spacing.lg,
    paddingBottom: 100,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: Colors.textSecondary,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
    flex: 1,
  },
  urlInput: {
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    color: Colors.textMain,
    fontSize: 14,
    padding: 12,
    marginBottom: 10,
    fontFamily: 'monospace',
  },
  testRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  testStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  testText: {
    fontSize: 13,
    fontWeight: '600',
  },
  modeDesc: {
    color: Colors.textMuted,
    fontSize: 12,
    marginTop: 8,
    textAlign: 'center',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.glassBorder,
  },
  settingLabel: {
    color: Colors.textMain,
    fontSize: 15,
  },
  lockBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  lockText: {
    fontSize: 12,
    fontWeight: '700',
  },
  lockReason: {
    color: Colors.danger,
    fontSize: 13,
    marginBottom: 12,
    fontStyle: 'italic',
  },
  riskGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  riskItem: {
    minWidth: '45%',
    gap: 2,
  },
  riskLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    textTransform: 'uppercase',
  },
  riskValue: {
    color: Colors.textMain,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  profileAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  profileAvatarText: {
    color: Colors.primary,
    fontSize: 20,
    fontWeight: '800',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    color: Colors.textMain,
    fontSize: 16,
    fontWeight: '700',
  },
  profileEmail: {
    color: Colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  aboutText: {
    color: Colors.textMain,
    fontSize: 16,
    fontWeight: '600',
  },
  aboutVersion: {
    color: Colors.textMuted,
    fontSize: 13,
    marginTop: 4,
  },
  logoutButton: {
    marginTop: Spacing.sm,
    paddingVertical: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.danger,
  },
});
