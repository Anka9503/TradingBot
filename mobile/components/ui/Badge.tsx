import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radius } from '../../constants/colors';

interface BadgeProps {
  type: 'buy' | 'sell' | 'wait' | 'open';
  label?: string;
  size?: 'sm' | 'md';
}

const badgeColors = {
  buy: { bg: Colors.successGlow, text: Colors.success, border: Colors.success },
  sell: { bg: Colors.dangerGlow, text: Colors.danger, border: Colors.danger },
  wait: { bg: 'rgba(71,85,105,0.15)', text: Colors.waitColor, border: Colors.waitColor },
  open: { bg: Colors.primaryGlow, text: Colors.primary, border: Colors.primary },
};

export function Badge({ type, label, size = 'md' }: BadgeProps) {
  const colors = badgeColors[type];
  const text = label || type.toUpperCase();
  const isSmall = size === 'sm';

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: colors.bg,
          borderColor: colors.border,
          paddingHorizontal: isSmall ? 8 : 12,
          paddingVertical: isSmall ? 3 : 5,
        },
      ]}
    >
      {/* Dot indicator */}
      <View style={[styles.dot, { backgroundColor: colors.text }]} />
      <Text
        style={[
          styles.text,
          { color: colors.text, fontSize: isSmall ? 10 : 12 },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: Radius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  text: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
