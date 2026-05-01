import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Colors, Spacing, Radius } from '../constants/colors';
import { Strings } from '../constants/strings';
import { Button } from '../components/ui/Button';

interface FeatureCardProps {
  icon: string;
  title: string;
  description: string;
}

function FeatureCard({ icon, title, description }: FeatureCardProps) {
  return (
    <View style={styles.featureCard}>
      <Text style={styles.featureIcon}>{icon}</Text>
      <Text style={styles.featureTitle}>{title}</Text>
      <Text style={styles.featureDesc}>{description}</Text>
    </View>
  );
}

export default function LandingScreen() {
  return (
    <View style={styles.gradient}>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.headerSection}>
            <View style={styles.logoBadge}>
              <Text style={styles.logoBadgeText}>AI</Text>
            </View>
            <Text style={styles.logoText}>ANKA</Text>
            <Text style={styles.logoSubText}>TRADING</Text>
            <View style={styles.divider} />
            <Text style={styles.tagline}>
              AI-д суурилсан алтны арилжааны платформ
            </Text>
          </View>

          {/* Feature cards */}
          <View style={styles.featuresContainer}>
            <FeatureCard
              icon={'\uD83E\uDD16'}
              title={Strings.landingFeature1Title}
              description={Strings.landingFeature1Desc}
            />
            <FeatureCard
              icon={'\uD83D\uDCCA'}
              title={Strings.landingFeature2Title}
              description={Strings.landingFeature2Desc}
            />
            <FeatureCard
              icon={'\u26A1'}
              title={Strings.landingFeature3Title}
              description={Strings.landingFeature3Desc}
            />
          </View>

          {/* Buttons */}
          <View style={styles.buttonContainer}>
            <Button
              title={Strings.getStarted}
              onPress={() => router.push('/(auth)/register')}
              style={styles.getStartedButton}
            />
            <Button
              title={Strings.signIn}
              onPress={() => router.push('/(auth)/login')}
              variant="outline"
              style={styles.signInButton}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
    backgroundColor: Colors.bgDark,
  },
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
    paddingVertical: 40,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  logoBadgeText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '900',
  },
  logoText: {
    fontSize: 48,
    fontWeight: '900',
    color: Colors.textMain,
    letterSpacing: 10,
    textShadowColor: Colors.primaryGlow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 30,
  },
  logoSubText: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 16,
    marginTop: 2,
  },
  divider: {
    width: 40,
    height: 2,
    backgroundColor: Colors.primary,
    borderRadius: 1,
    marginVertical: 20,
    opacity: 0.6,
  },
  tagline: {
    color: Colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  featuresContainer: {
    gap: Spacing.md,
    marginBottom: 40,
  },
  featureCard: {
    backgroundColor: Colors.glass,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  featureIcon: {
    fontSize: 32,
    marginBottom: Spacing.sm,
  },
  featureTitle: {
    color: Colors.textMain,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  featureDesc: {
    color: Colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  buttonContainer: {
    gap: Spacing.md,
  },
  getStartedButton: {
    paddingVertical: 16,
    borderRadius: Radius.md,
  },
  signInButton: {
    paddingVertical: 16,
    borderRadius: Radius.md,
  },
});
