import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius } from '../../constants/colors';

interface StatItem {
  label: string;
  value: string;
  color?: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

interface StatRowProps {
  stats: StatItem[];
}

export function StatRow({ stats }: StatRowProps) {
  if (!stats.length) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      {stats.map((stat, i) => (
        <View key={`${stat.label}-${i}`} style={styles.card}>
          <View style={styles.labelRow}>
            {stat.icon ? (
              <Ionicons name={stat.icon} size={12} color={Colors.textMuted} />
            ) : null}
            <Text style={styles.label} numberOfLines={1}>
              {stat.label}
            </Text>
          </View>
          <Text
            style={[styles.value, stat.color ? { color: stat.color } : null]}
            numberOfLines={1}
          >
            {stat.value}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 2,
    gap: 8,
  },
  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minWidth: 110,
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  value: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
});
