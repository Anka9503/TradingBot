import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radius, Shadows } from '../../constants/colors';
import { ImportedTrade } from '../../types/api';
import { Badge } from './Badge';

interface TradeRowProps {
  trade: ImportedTrade;
  onPress?: () => void;
}

function getStatusBadgeType(status: ImportedTrade['status']): 'buy' | 'sell' | 'open' {
  switch (status) {
    case 'win':
      return 'buy';
    case 'loss':
      return 'sell';
    default:
      return 'open';
  }
}

function getStatusLabel(status: ImportedTrade['status']): string {
  switch (status) {
    case 'win':
      return 'WIN';
    case 'loss':
      return 'LOSS';
    case 'open':
      return 'OPEN';
    default:
      return 'CLOSED';
  }
}

function getAccentColor(status: ImportedTrade['status']): string {
  switch (status) {
    case 'win':
      return Colors.success;
    case 'loss':
      return Colors.danger;
    default:
      return Colors.primary;
  }
}

function formatPrice(price: number | null): string {
  if (price === null || price === undefined) return '--';
  return price.toFixed(price >= 100 ? 2 : price >= 1 ? 4 : 5);
}

function formatPnL(profit: number | null): string {
  if (profit === null || profit === undefined) return '--';
  const sign = profit >= 0 ? '+' : '';
  return `${sign}$${profit.toFixed(2)}`;
}

export function TradeRow({ trade, onPress }: TradeRowProps) {
  const accent = getAccentColor(trade.status);
  const pnlColor =
    trade.profit !== null
      ? trade.profit >= 0
        ? Colors.success
        : Colors.danger
      : Colors.textMuted;

  return (
    <TouchableOpacity
      style={[styles.container]}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress}
    >
      {/* Left accent stripe */}
      <View style={[styles.accentStripe, { backgroundColor: accent }]} />

      <View style={styles.body}>
        <View style={styles.topRow}>
          <View style={styles.leftGroup}>
            <Badge type={trade.type === 'BUY' ? 'buy' : 'sell'} size="sm" />
            <Text style={styles.symbol}>{trade.symbol}</Text>
          </View>
          <Badge
            type={getStatusBadgeType(trade.status)}
            label={getStatusLabel(trade.status)}
            size="sm"
          />
        </View>

        <View style={styles.bottomRow}>
          <View style={styles.priceGroup}>
            <Text style={styles.priceLabel}>Entry</Text>
            <Text style={styles.priceValue}>{formatPrice(trade.open_price)}</Text>
          </View>
          <View style={styles.priceGroup}>
            <Text style={styles.priceLabel}>Exit</Text>
            <Text style={styles.priceValue}>{formatPrice(trade.close_price)}</Text>
          </View>
          <View style={styles.pnlGroup}>
            <Text style={styles.priceLabel}>P&L</Text>
            <Text style={[styles.pnlValue, { color: pnlColor }]}>
              {formatPnL(trade.profit)}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    flexDirection: 'row',
    overflow: 'hidden',
    ...Shadows.cardDefault,
  },
  accentStripe: {
    width: 4,
  },
  body: {
    flex: 1,
    padding: 14,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  symbol: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 20,
  },
  priceGroup: {
    gap: 3,
  },
  priceLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  priceValue: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  pnlGroup: {
    marginLeft: 'auto',
    alignItems: 'flex-end',
    gap: 3,
  },
  pnlValue: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
});
