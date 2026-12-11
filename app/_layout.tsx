import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { Colors } from '../constants/colors';

function getRoleDashboardRoute(role?: string) {
  switch (role) {
    case 'admin':
      return '/(admin)' as const;
    case 'hospital':
      return '/(provider)/hospital' as const;
    case 'bloodBank':
      return '/(provider)/blood-bank' as const;
    case 'oxygenProvider':
      return '/(provider)/oxygen' as const;
    case 'ambulanceProvider':
      return '/(provider)/ambulance' as const;
    case 'doctor':
      return '/(provider)/doctor' as const;
    case 'patient':
    case 'patientAttendant':
    case 'patient_attendant':
    case 'attendant':
    default:
      return '/(patient)' as const;
  }
}

function AuthNavigationGuard() {
  const router = useRouter();
  const segments = useSegments();
  const { currentUser, pendingVerificationUser, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    const segmentList = segments as string[];
    const rootSegment = segmentList[0];
    const subSegment = segmentList[1];
    const isAuthGroup = rootSegment === '(auth)';
    const isVerifyScreen = isAuthGroup && subSegment === 'verify-email';
    const isPatientGroup = rootSegment === '(patient)';
    const isLanding = !rootSegment || rootSegment === 'index';

    // 1. Unverified patient account: block Patient Dashboard & auth forms -> force Verify Email screen
    if (pendingVerificationUser && !currentUser) {
      if (!isVerifyScreen && !isLanding) {
        router.replace('/(auth)/verify-email');
      }
      return;
    }

    // 2. Signed-out user somehow sitting on Verify Email -> return to Sign In
    if (!currentUser && !pendingVerificationUser) {
      if (isVerifyScreen) {
        router.replace('/(auth)/login');
      } else if (isPatientGroup) {
        router.replace('/(auth)/login');
      }
      return;
    }

    // 3. Verified / authenticated user still on any (auth) screen -> route to their role dashboard
    if (currentUser && isAuthGroup) {
      router.replace(getRoleDashboardRoute(currentUser.role));
    }
  }, [currentUser, pendingVerificationUser, loading, segments, router]);

  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <AuthNavigationGuard />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)/login" />
          <Stack.Screen name="(auth)/signup" />
          <Stack.Screen name="(auth)/verify-email" />
          <Stack.Screen name="(auth)/forgot-password" />
          <Stack.Screen name="(patient)/index" />
          <Stack.Screen name="(patient)/new-case" />
          <Stack.Screen name="(patient)/case-details" />
          <Stack.Screen name="(patient)/feedback" />
          <Stack.Screen name="(patient)/patient-links" />
          <Stack.Screen name="(admin)/index" />
          <Stack.Screen name="(provider)/hospital" />
          <Stack.Screen name="(provider)/blood-bank" />
          <Stack.Screen name="(provider)/oxygen" />
          <Stack.Screen name="(provider)/ambulance" />
          <Stack.Screen name="(provider)/doctor" />
          <Stack.Screen name="(common)/notifications" />
          <Stack.Screen name="(common)/profile" />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
