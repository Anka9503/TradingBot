import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radius } from '../../constants/colors';

interface ToggleProps {
  options: [string, string];
  selected: number;
  onSelect: (index: number) => void;
  colors?: [string, string];
}

export function Toggle({ options, selected, onSelect, colors }: ToggleProps) {
  const activeColor = colors
    ? colors[selected]
    : Colors.primary;

  return (
    <View style={styles.container}>
      {options.map((option, i) => (
        <TouchableOpacity
          key={option}
          style={[
            styles.option,
            selected === i && { backgroundColor: activeColor },
          ]}
          onPress={() => onSelect(i)}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.text,
              selected === i
                ? styles.activeText
                : styles.inactiveText,
            ]}
          >
            {option}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: 3,
  },
  option: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.xs,
    alignItems: 'center',
  },
  text: {
    fontSize: 14,
    fontWeight: '600',
  },
  activeText: {
    color: '#fff',
  },
  inactiveText: {
    color: Colors.textMuted,
  },
});
