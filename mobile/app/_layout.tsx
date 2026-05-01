import React, { useEffect } from 'react';
import { Stack, Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Colors } from '../constants/colors';
import { useApiUrl } from '../hooks/useApiUrl';
import { AuthProvider, useAuth } from '../contexts/AuthContext';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { loaded } = useApiUrl();
  const { isAuthenticated, isLoading, mt5Configured } = useAuth();

  useEffect(() => {
    if (loaded && !isLoading) {
      SplashScreen.hideAsync();
    }
  }, [loaded, isLoading]);

  if (!loaded || isLoading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Colors.bgDark,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  // Not authenticated: show landing + auth screens
  if (!isAuthenticated) {
    return (
      <>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.bgDark },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="landing" />
          <Stack.Screen name="(auth)" />

          {/* Hide these screens when not authenticated */}
          <Stack.Screen
            name="(tabs)"
            options={{ headerShown: false }}
            redirect
          />
          <Stack.Screen name="chat" redirect />
          <Stack.Screen name="mt5-setup" redirect />
        </Stack>
        <Redirect href="/landing" />
      </>
    );
  }

  // Authenticated but MT5 not configured
  if (!mt5Configured) {
    return (
      <>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.bgDark },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="mt5-setup" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="chat"
            options={{
              presentation: 'modal',
              animation: 'slide_from_bottom',
            }}
          />

          {/* Hide auth screens when authenticated */}
          <Stack.Screen name="landing" redirect />
          <Stack.Screen name="(auth)" redirect />
        </Stack>
        <Redirect href="/mt5-setup" />
      </>
    );
  }

  // Fully authenticated
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.bgDark },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="chat"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen name="mt5-setup" />

        {/* Hide auth screens when authenticated */}
        <Stack.Screen name="landing" redirect />
        <Stack.Screen name="(auth)" redirect />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
