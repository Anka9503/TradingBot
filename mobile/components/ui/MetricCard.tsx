import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Radius, Shadows } from '../../constants/colors';

interface MetricCardProps {
  title: string;
  value: string;
  subtitle?: string;
  valueColor?: string;
  icon?: React.ReactNode;
  accentColor?: string;
  style?: ViewStyle;
}

export function MetricCard({
  title,
  value,
  subtitle,
  valueColor,
  icon,
  accentColor,
  style,
}: MetricCardProps) {
  const accent = accentColor || Colors.primary;

  return (
    <View style={[styles.container, Shadows.cardDefault, style]}>
      {/* Top accent bar */}
      <View style={[styles.accentBar, { backgroundColor: accent }]} />

      <View style={styles.header}>
        {icon && (
          <View style={[styles.iconWrap, { backgroundColor: `${accent}18` }]}>
            {icon}
          </View>
        )}
        <Text style={styles.title}>{title}</Text>
      </View>

      <Text
        style={[styles.value, valueColor ? { color: valueColor } : null]}
        numberOfLines={1}
      >
        {value}
      </Text>

      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    borderTopWidth: 0,
    padding: 16,
    gap: 6,
    overflow: 'hidden',
  },
  accentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  value: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
