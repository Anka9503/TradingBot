import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radius } from '../../constants/colors';

interface MoodSelectorProps {
  value: number | null;
  onChange: (mood: number) => void;
}

interface MoodOption {
  mood: number;
  emoji: string;
  label: string;
}

const MOODS: MoodOption[] = [
  { mood: 1, emoji: '\uD83D\uDE2B', label: 'Terrible' },
  { mood: 2, emoji: '\uD83D\uDE1F', label: 'Bad' },
  { mood: 3, emoji: '\uD83D\uDE10', label: 'Neutral' },
  { mood: 4, emoji: '\uD83D\uDE0A', label: 'Good' },
  { mood: 5, emoji: '\uD83E\uDD29', label: 'Great' },
];

export function MoodSelector({ value, onChange }: MoodSelectorProps) {
  return (
    <View style={styles.container}>
      {MOODS.map(({ mood, emoji, label }) => {
        const isSelected = value === mood;
        return (
          <TouchableOpacity
            key={mood}
            style={[styles.moodButton, isSelected && styles.selectedButton]}
            onPress={() => onChange(mood)}
            activeOpacity={0.7}
          >
            <Text style={styles.emoji}>{emoji}</Text>
            <Text style={[styles.label, isSelected && styles.selectedLabel]}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  moodButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    backgroundColor: Colors.bgCard,
    gap: 6,
  },
  selectedButton: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryGlow,
    borderWidth: 2,
  },
  emoji: {
    fontSize: 24,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textMuted,
  },
  selectedLabel: {
    color: Colors.primary,
    fontWeight: '600',
  },
});
