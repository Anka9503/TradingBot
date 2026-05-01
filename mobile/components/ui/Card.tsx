import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Radius, Shadows } from '../../constants/colors';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  highlight?: 'success' | 'danger' | 'warning' | 'primary' | 'accent';
  glow?: boolean;
  noPadding?: boolean;
}

const highlightColors: Record<string, { border: string; glow: string }> = {
  success: { border: Colors.success, glow: Colors.successGlow },
  danger: { border: Colors.danger, glow: Colors.dangerGlow },
  warning: { border: Colors.warning, glow: Colors.warningGlow },
  primary: { border: Colors.primary, glow: Colors.primaryGlow },
  accent: { border: Colors.accent, glow: Colors.accentGlow },
};

export function Card({ children, style, highlight, glow, noPadding }: CardProps) {
  const hc = highlight ? highlightColors[highlight] : null;

  return (
    <View
      style={[
        styles.card,
        hc && { borderColor: hc.border, borderWidth: 1 },
        glow && Shadows.cardDefault,
        hc && glow && Shadows.cardGlow(hc.border),
        noPadding && { padding: 0 },
        style,
      ]}
    >
      {/* Top accent line for highlighted cards */}
      {hc && <View style={[styles.accentLine, { backgroundColor: hc.border }]} />}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: 20,
    overflow: 'hidden',
  },
  accentLine: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 2,
    borderRadius: 1,
  },
});
