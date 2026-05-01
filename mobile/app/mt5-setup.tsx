import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius } from '../constants/colors';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';

// ===== Түгээмэл MT5 брокеруудын серверүүд =====
const MT5_SERVERS = [
  // ICMarkets
  'ICMarketsSC-Demo',
  'ICMarketsSC-MT5',
  'ICMarketsSC-MT5-2',
  'ICMarketsSC-MT5-3',
  'ICMarketsSC-MT5-4',
  'ICMarketsEU-MT5',
  'ICMarketsEU-MT5-2',
  // Exness
  'Exness-MT5Real',
  'Exness-MT5Real2',
  'Exness-MT5Real3',
  'Exness-MT5Real4',
  'Exness-MT5Real5',
  'Exness-MT5Real6',
  'Exness-MT5Real7',
  'Exness-MT5Real8',
  'Exness-MT5Real9',
  'Exness-MT5Real10',
  'Exness-MT5Trial',
  'Exness-MT5Trial2',
  'Exness-MT5Trial3',
  'Exness-MT5Trial4',
  'Exness-MT5Trial5',
  'Exness-MT5Trial6',
  'Exness-MT5Trial7',
  // XM
  'XMGlobal-MT5',
  'XMGlobal-MT5 2',
  'XMGlobal-MT5 3',
  'XMGlobal-MT5 4',
  'XMGlobal-Demo MT5',
  'XMGlobal-Demo MT5 2',
  // FXTM
  'ForexTimeFXTM-Demo01',
  'ForexTimeFXTM-MT5',
  'ForexTimeFXTM-MT5-2',
  'FXTM-Demo',
  'FXTM-MT5',
  // Pepperstone
  'Pepperstone-MT5-Live01',
  'Pepperstone-MT5-Live02',
  'Pepperstone-MT5-Live03',
  'Pepperstone-MT5-Demo01',
  'Pepperstone-Demo',
  // FBS
  'FBS-Demo',
  'FBS-Real-1',
  'FBS-Real-2',
  'FBS-Real-3',
  'FBS-Real-4',
  'FBS-Real-5',
  // RoboForex
  'RoboForex-MT5',
  'RoboForex-Demo',
  'RoboForex-ECN',
  'RoboForex-Prime',
  // HFM (HotForex)
  'HFMarketsGroup-Demo',
  'HFMarketsGroup-MT5',
  'HFMarketsGroup-MT5-2',
  'HFMarketsSV-MT5',
  'HFMarketsSV-Demo',
  // Deriv
  'Deriv-Demo',
  'Deriv-Server',
  'Deriv-Server-02',
  // Tickmill
  'Tickmill-Demo',
  'Tickmill-Live',
  'Tickmill-Live02',
  // OctaFX
  'OctaFX-Demo',
  'OctaFX-Real',
  'OctaFX-Real2',
  // Alpari
  'Alpari-MT5',
  'Alpari-MT5-Demo',
  // FP Markets
  'FPMarkets-MT5-Live',
  'FPMarkets-MT5-Live2',
  'FPMarkets-MT5-Demo',
  // Admirals (Admiral Markets)
  'AdmiralMarkets-MT5',
  'AdmiralMarkets-Demo',
  'Admirals-MT5',
  'AdmiralsGroup-MT5',
  // AvaTrade
  'AvaTrade-MT5',
  'AvaTrade-Demo',
  // OANDA
  'OANDA-MT5-Live',
  'OANDA-MT5-Practice',
  // InstaForex
  'InstaForex-MT5',
  'InstaForex-Demo',
  // LiteFinance
  'LiteFinance-MT5-Demo',
  'LiteFinance-MT5-Live',
  // ThinkMarkets
  'ThinkMarkets-Demo',
  'ThinkMarkets-Live',
  // Vantage
  'VantageInternational-Demo',
  'VantageInternational-Live',
  'VantageInternational-Live 2',
  // FxPro
  'FxPro-MT5',
  'FxPro-Demo',
  // Axi
  'AxiTrader-MT5-Demo',
  'AxiTrader-MT5-Live',
  // Eightcap
  'Eightcap-Demo',
  'Eightcap-Live',
  // NAGA
  'NAGA-Demo',
  'NAGA-Live',
  // XTB
  'XTB-MT5',
  'XTB-Demo',
  // BlackBull
  'BlackBullMarkets-Demo',
  'BlackBullMarkets-Live',
  // Forex.com
  'FOREX.com-MT5-Demo',
  'FOREX.com-MT5-Live',
  // IronFX
  'IronFX-MT5-Live',
  'IronFX-MT5-Demo',
  // EBC Financial Group
  'EBCFinancialGroupKY-Live01',
  'EBCFinancialGroupKY-Live02',
  'EBCFinancialGroupKY-Live03',
  'EBCFinancialGroupKY-Demo01',
  'EBCFinancialGroupKY-Demo02',
  'EBCFinancialGroupUK-Live01',
  'EBCFinancialGroupUK-Live02',
  'EBCFinancialGroupAU-Live01',
  'EBCFinancialGroupSVG-Live01',
];

export default function MT5SetupScreen() {
  const { setMT5Configured } = useAuth();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showServerDropdown, setShowServerDropdown] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const serverInputRef = useRef<TextInput>(null);

  // Серверүүдийг хайлтаар шүүх
  const filteredServers = useMemo(() => {
    if (!server.trim()) return MT5_SERVERS;
    const query = server.toLowerCase();
    return MT5_SERVERS.filter((s) => s.toLowerCase().includes(query));
  }, [server]);

  const handleServerSelect = (selectedServer: string) => {
    setServer(selectedServer);
    setShowServerDropdown(false);
    Keyboard.dismiss();
  };

  const handleServerChange = (text: string) => {
    setServer(text);
    setShowServerDropdown(true);
  };

  const handleSetup = async () => {
    setError('');
    setSuccess(false);

    if (!login.trim()) {
      setError('MT5 данс дугаар оруулна уу');
      return;
    }
    if (!password.trim()) {
      setError('MT5 нууц үг оруулна уу');
      return;
    }
    if (!server.trim()) {
      setError('MT5 сервер оруулна уу');
      return;
    }

    setLoading(true);
    try {
      const result = await api.mt5Setup({
        login: login.trim(),
        password: password.trim(),
        server: server.trim(),
        platform: 'mt5',
      });

      if (result.status === 'connected') {
        setSuccess(true);
        setMT5Configured(true);
        setTimeout(() => {
          router.replace('/(tabs)');
        }, 1500);
      } else {
        setError(result.message || 'MT5 холболт амжилтгүй');
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'MT5 холболт амжилтгүй';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = () => {
    setMT5Configured(true);
    router.replace('/(tabs)');
  };

  const renderServerItem = ({ item }: { item: string }) => {
    // Хайлтын үг тодруулах
    const query = server.toLowerCase();
    const idx = item.toLowerCase().indexOf(query);

    return (
      <TouchableOpacity
        style={styles.serverItem}
        onPress={() => handleServerSelect(item)}
        activeOpacity={0.6}
      >
        <Ionicons
          name="server-outline"
          size={16}
          color={Colors.textMuted}
          style={styles.serverIcon}
        />
        {query && idx >= 0 ? (
          <Text style={styles.serverItemText}>
            {item.substring(0, idx)}
            <Text style={styles.serverHighlight}>
              {item.substring(idx, idx + query.length)}
            </Text>
            {item.substring(idx + query.length)}
          </Text>
        ) : (
          <Text style={styles.serverItemText}>{item}</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.headerSection}>
            <View style={styles.iconCircle}>
              <Ionicons
                name="bar-chart-outline"
                size={32}
                color={Colors.primary}
              />
            </View>
            <Text style={styles.title}>MT5 Данс Холбох</Text>
            <Text style={styles.subtitle}>
              MT5 данс холбож арилжааны түүхээ автомат татна
            </Text>
          </View>

          {/* Form */}
          <Card style={styles.formCard}>
            {error ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {success ? (
              <View style={styles.successContainer}>
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={Colors.success}
                />
                <Text style={styles.successText}>
                  MT5 амжилттай холбогдлоо!
                </Text>
              </View>
            ) : null}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>MT5 Login (Данс дугаар)</Text>
              <TextInput
                style={styles.input}
                value={login}
                onChangeText={setLogin}
                placeholder="Жнь: 12345678"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="number-pad"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>MT5 Нууц үг</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="MT5 нууц үг..."
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeButton}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={22}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* MT5 Server - Autocomplete dropdown */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>MT5 Сервер</Text>
              <View style={styles.serverInputContainer}>
                <Ionicons
                  name="search-outline"
                  size={18}
                  color={Colors.textMuted}
                  style={styles.searchIcon}
                />
                <TextInput
                  ref={serverInputRef}
                  style={styles.serverInput}
                  value={server}
                  onChangeText={handleServerChange}
                  onFocus={() => setShowServerDropdown(true)}
                  placeholder="Сервер хайх... (жнь: Exness, ICMarkets)"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {server.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setServer('');
                      setShowServerDropdown(true);
                      serverInputRef.current?.focus();
                    }}
                    style={styles.clearButton}
                  >
                    <Ionicons
                      name="close-circle"
                      size={20}
                      color={Colors.textMuted}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {/* Dropdown list */}
              {showServerDropdown && (
                <View style={styles.dropdownContainer}>
                  <View style={styles.dropdownHeader}>
                    <Text style={styles.dropdownHeaderText}>
                      {server.trim()
                        ? `${filteredServers.length} сервер олдлоо`
                        : 'Түгээмэл серверүүд'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setShowServerDropdown(false)}
                    >
                      <Ionicons
                        name="chevron-up"
                        size={18}
                        color={Colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  {filteredServers.length > 0 ? (
                    <ScrollView
                      style={styles.dropdownList}
                      keyboardShouldPersistTaps="handled"
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={true}
                    >
                      {filteredServers.map((item) => (
                        <React.Fragment key={item}>
                          {renderServerItem({ item })}
                        </React.Fragment>
                      ))}
                    </ScrollView>
                  ) : (
                    <View style={styles.noResultContainer}>
                      <Ionicons
                        name="alert-circle-outline"
                        size={20}
                        color={Colors.textMuted}
                      />
                      <Text style={styles.noResultText}>
                        Сервер олдсонгүй
                      </Text>
                      <Text style={styles.noResultHint}>
                        Серверийн нэрийг гараар бичиж оруулна уу
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            <Button
              title={loading ? 'Холбогдож байна...' : '🔗 Холболт шалгах'}
              onPress={handleSetup}
              loading={loading}
              disabled={loading || success}
              style={styles.setupButton}
            />
          </Card>

          {/* Skip link */}
          <TouchableOpacity
            onPress={handleSkip}
            style={styles.skipContainer}
          >
            <Text style={styles.skipText}>Дараа тохируулах</Text>
            <Ionicons
              name="arrow-forward"
              size={16}
              color={Colors.textMuted}
            />
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgDark,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.xxl,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
    paddingHorizontal: Spacing.lg,
  },
  formCard: {
    marginBottom: Spacing.lg,
  },
  errorContainer: {
    backgroundColor: Colors.dangerGlow,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.danger,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 13,
    textAlign: 'center',
  },
  successContainer: {
    backgroundColor: Colors.successGlow,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.success,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  successText: {
    color: Colors.success,
    fontSize: 14,
    fontWeight: '600',
  },
  inputGroup: {
    marginBottom: Spacing.lg,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  input: {
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    color: Colors.textMain,
    fontSize: 15,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
  passwordInput: {
    flex: 1,
    color: Colors.textMain,
    fontSize: 15,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
  },
  eyeButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
  },
  // Server autocomplete styles
  serverInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    paddingHorizontal: Spacing.md,
  },
  searchIcon: {
    marginRight: Spacing.sm,
  },
  serverInput: {
    flex: 1,
    color: Colors.textMain,
    fontSize: 15,
    paddingVertical: 14,
  },
  clearButton: {
    padding: Spacing.xs,
    marginLeft: Spacing.xs,
  },
  dropdownContainer: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorderHover,
    overflow: 'hidden',
  },
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.glassBorder,
  },
  dropdownHeaderText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  dropdownList: {
    maxHeight: 220,
  },
  serverItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.glassBorder,
  },
  serverIcon: {
    marginRight: Spacing.sm,
  },
  serverItemText: {
    color: Colors.textMain,
    fontSize: 14,
    flex: 1,
  },
  serverHighlight: {
    color: Colors.primary,
    fontWeight: '700',
  },
  noResultContainer: {
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  noResultText: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  noResultHint: {
    color: Colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
  },
  setupButton: {
    paddingVertical: 14,
    borderRadius: Radius.md,
    marginTop: Spacing.sm,
  },
  skipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.lg,
  },
  skipText: {
    color: Colors.textMuted,
    fontSize: 14,
  },
});
