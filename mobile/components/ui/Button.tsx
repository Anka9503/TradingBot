import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  View,
} from 'react-native';
import { Colors, Radius, Shadows } from '../../constants/colors';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'success' | 'danger' | 'outline' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
}

const variantStyles = {
  primary: { bg: Colors.primary, text: '#000', border: Colors.primary },
  success: { bg: Colors.success, text: '#000', border: Colors.success },
  danger: { bg: 'transparent', text: Colors.danger, border: Colors.danger },
  outline: { bg: 'transparent', text: Colors.textSecondary, border: Colors.glassBorderHover },
  ghost: { bg: 'transparent', text: Colors.textSecondary, border: 'transparent' },
};

const sizeStyles = {
  sm: { paddingV: 8, paddingH: 16, fontSize: 13, radius: Radius.sm },
  md: { paddingV: 12, paddingH: 24, fontSize: 15, radius: Radius.md },
  lg: { paddingV: 16, paddingH: 32, fontSize: 16, radius: Radius.md },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  size = 'md',
  icon,
}: ButtonProps) {
  const colors = variantStyles[variant];
  const sizing = sizeStyles[size];
  const isSolid = variant === 'primary' || variant === 'success';

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          backgroundColor: colors.bg,
          borderColor: colors.border,
          opacity: disabled ? 0.4 : 1,
          paddingVertical: sizing.paddingV,
          paddingHorizontal: sizing.paddingH,
          borderRadius: sizing.radius,
        },
        isSolid && Shadows.cardGlow(colors.bg),
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.text} />
      ) : (
        <View style={styles.inner}>
          {icon && <View>{icon}</View>}
          <Text
            style={[
              styles.text,
              {
                color: colors.text,
                fontSize: sizing.fontSize,
                fontWeight: isSolid ? '700' : '600',
              },
            ]}
          >
            {title}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    letterSpacing: 0.3,
  },
});
