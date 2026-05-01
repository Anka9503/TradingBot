import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, LayoutAnimation, Platform, UIManager } from 'react-native';
import { Colors, Radius, Shadows } from '../../constants/colors';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface SegmentedControlProps {
  options: string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}

export function SegmentedControl({ options, selectedIndex, onSelect }: SegmentedControlProps) {
  const handlePress = (index: number) => {
    if (index === selectedIndex) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    onSelect(index);
  };

  if (!options.length) return null;

  const safeIndex = Math.max(0, Math.min(selectedIndex, options.length - 1));

  return (
    <View style={styles.container}>
      {options.map((option, i) => {
        const isActive = i === safeIndex;
        return (
          <TouchableOpacity
            key={`${option}-${i}`}
            style={[styles.segment, isActive && styles.activeSegment]}
            onPress={() => handlePress(i)}
            activeOpacity={0.7}
          >
            <Text style={[styles.text, isActive ? styles.activeText : styles.inactiveText]}>
              {option}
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
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeSegment: {
    backgroundColor: Colors.primary,
    ...Shadows.cardGlow(Colors.primary),
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  activeText: {
    color: '#000',
  },
  inactiveText: {
    color: Colors.textMuted,
  },
});
