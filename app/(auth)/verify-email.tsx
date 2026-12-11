import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  AppState,
  Platform,
  type AppStateStatus,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { CareBridgeLogoIcon } from '../../components/common/Icons';
import { Colors } from '../../constants/colors';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import {
  MailCheck,
  RefreshCw,
  Send,
  LogOut,
  AlertCircle,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react-native';

const RESEND_COOLDOWN_SECONDS = 60;
const AUTO_RECHECK_MIN_INTERVAL_MS = 2500;

export default function VerifyEmailScreen() {
  const router = useRouter();
  const {
    pendingVerificationUser,
    firebaseUser,
    verificationNotice,
    checkEmailVerification,
    resendVerificationEmail,
    cancelPendingVerification,
  } = useAuth();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const checkInFlightRef = useRef(false);
  const lastAutoCheckAtRef = useRef(0);

  const registeredEmail =
    pendingVerificationUser?.email || firebaseUser?.email || 'your registered email';

  // Cooldown countdown timer for Resend Verification Email
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const runVerificationCheck = useCallback(
    async (source: 'manual' | 'auto') => {
      if (checkInFlightRef.current) return;

      if (source === 'auto') {
        const now = Date.now();
        if (now - lastAutoCheckAtRef.current < AUTO_RECHECK_MIN_INTERVAL_MS) {
          return;
        }
        lastAutoCheckAtRef.current = now;
      }

      checkInFlightRef.current = true;
      if (source === 'manual') {
        setChecking(true);
        setStatusMessage(null);
      }

      try {
        const res = await checkEmailVerification();
        if (res.verified) {
          setStatusMessage({
            type: 'success',
            text: 'Email verified! Redirecting you to your Patient Dashboard...',
          });
          router.replace('/(patient)');
          return;
        }

        if (source === 'manual') {
          if (res.error) {
            setStatusMessage({ type: 'error', text: res.error });
          } else {
            setStatusMessage({
              type: 'warning',
              text: 'Your email is not verified yet. Open the verification link in your inbox (check Spam/Junk too), then tap "I\'ve Verified My Email" again.',
            });
          }
        }
      } finally {
        checkInFlightRef.current = false;
        if (source === 'manual') {
          setChecking(false);
        }
      }
    },
    [checkEmailVerification, router]
  );

  // Automatic re-check when mobile app returns to foreground (AppState)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void runVerificationCheck('auto');
      }
    });
    return () => {
      subscription.remove();
    };
  }, [runVerificationCheck]);

  // Automatic re-check when browser window/tab regains focus (Web)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleFocus = () => {
      void runVerificationCheck('auto');
    };
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void runVerificationCheck('auto');
      }
    };

    window.addEventListener('focus', handleFocus);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      window.removeEventListener('focus', handleFocus);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [runVerificationCheck]);

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setStatusMessage(null);

    try {
      const res = await resendVerificationEmail();
      if (res.alreadyVerified) {
        setStatusMessage({
          type: 'success',
          text: 'Your email is already verified! Opening your Patient Dashboard...',
        });
        router.replace('/(patient)');
        return;
      }

      if (res.success) {
        setCooldown(RESEND_COOLDOWN_SECONDS);
        setStatusMessage({
          type: 'success',
          text: `Verification email resent to ${registeredEmail}. Please check your inbox and spam folder.`,
        });
      } else {
        if (res.rateLimited) {
          setCooldown(RESEND_COOLDOWN_SECONDS);
        }
        setStatusMessage({
          type: 'error',
          text:
            res.error ||
            'Unable to resend verification email right now. Please wait a moment and try again.',
        });
      }
    } finally {
      setResending(false);
    }
  };

  const handleBackToSignIn = async () => {
    setSigningOut(true);
    try {
      await cancelPendingVerification();
      router.replace('/(auth)/login');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Brand Row */}
        <View style={styles.brandHeader}>
          <CareBridgeLogoIcon size={48} />
          <View style={styles.brandTextRow}>
            <Text style={styles.brandTitle}>
              Care<Text style={styles.brandAccent}>Bridge</Text>
            </Text>
            <View style={styles.emergencyPill}>
              <Text style={styles.emergencyPillText}>PATIENT AUTH</Text>
            </View>
          </View>
        </View>

        <Card style={styles.card}>
          {/* Mail Verification Icon */}
          <View style={styles.iconWrap}>
            <View style={styles.iconCircle}>
              <MailCheck size={34} color={Colors.primary} />
            </View>
          </View>

          <Text style={styles.title}>Verify Your Email</Text>
          <Text style={styles.subtitle}>
            {verificationNotice ||
              'You must verify your email address before accessing your Patient Dashboard.'}
          </Text>

          {/* Registered Email Highlight Box */}
          <View style={styles.emailBox}>
            <Text style={styles.emailLabel}>Verification email sent to</Text>
            <Text style={styles.emailValue} selectable>
              {registeredEmail}
            </Text>
          </View>

          {/* Helpful Steps */}
          <View style={styles.stepsBox}>
            <View style={styles.stepRow}>
              <ShieldCheck size={15} color={Colors.primary} style={{ marginTop: 1 }} />
              <Text style={styles.stepText}>
                Open the verification link in your inbox (also check Spam or Junk).
              </Text>
            </View>
            <View style={styles.stepRow}>
              <Clock size={15} color={Colors.primary} style={{ marginTop: 1 }} />
              <Text style={styles.stepText}>
                Return here — we automatically check your verification status, or tap the button below.
              </Text>
            </View>
          </View>

          {/* Dynamic Feedback Banner */}
          {statusMessage && (
            <View
              style={[
                styles.feedbackBanner,
                statusMessage.type === 'success'
                  ? styles.feedbackSuccess
                  : statusMessage.type === 'error'
                  ? styles.feedbackError
                  : styles.feedbackWarning,
              ]}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 size={16} color={Colors.success} />
              ) : (
                <AlertCircle
                  size={16}
                  color={statusMessage.type === 'error' ? Colors.critical : Colors.emergency}
                />
              )}
              <Text
                style={[
                  styles.feedbackText,
                  statusMessage.type === 'success'
                    ? styles.feedbackTextSuccess
                    : statusMessage.type === 'error'
                    ? styles.feedbackTextError
                    : styles.feedbackTextWarning,
                ]}
              >
                {statusMessage.text}
              </Text>
            </View>
          )}

          {/* Primary Action: Check Verification Status */}
          <Button
            title="I've Verified My Email"
            onPress={() => runVerificationCheck('manual')}
            loading={checking}
            disabled={resending || signingOut}
            variant="primary"
            size="lg"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            style={styles.primaryBtn}
          />

          {/* Secondary Action: Resend Verification Email with 60s Cooldown */}
          <Button
            title={
              cooldown > 0
                ? `Resend Verification Email (${cooldown}s)`
                : 'Resend Verification Email'
            }
            onPress={handleResend}
            loading={resending}
            disabled={cooldown > 0 || checking || signingOut}
            variant="outline"
            size="md"
            icon={<Send size={15} color={Colors.primary} />}
            style={styles.secondaryBtn}
          />

          <View style={styles.divider} />

          {/* Back to Sign In / Use Another Account */}
          <TouchableOpacity
            style={styles.signOutBtn}
            onPress={handleBackToSignIn}
            disabled={signingOut || checking}
            activeOpacity={0.75}
          >
            <LogOut size={15} color={Colors.textSecondary} />
            <Text style={styles.signOutBtnText}>
              {signingOut ? 'Signing out...' : 'Back to Sign In / Use Another Account'}
            </Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 18,
  },
  brandTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  brandAccent: {
    color: '#0D9488',
  },
  emergencyPill: {
    backgroundColor: '#E6F4F6',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#B2DFDB',
  },
  emergencyPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.6,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    padding: 22,
    borderRadius: 22,
  },
  iconWrap: {
    alignItems: 'center',
    marginBottom: 14,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1.5,
    borderColor: '#B2DFDB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F3868',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 16,
  },
  emailBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  emailLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  emailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  stepsBox: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginBottom: 16,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  stepText: {
    flex: 1,
    fontSize: 12,
    color: '#0F766E',
    lineHeight: 17,
    fontWeight: '500',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginBottom: 14,
  },
  feedbackSuccess: {
    backgroundColor: Colors.successBg,
    borderColor: Colors.successBorder,
  },
  feedbackWarning: {
    backgroundColor: Colors.emergencyBg,
    borderColor: Colors.emergencyBorder,
  },
  feedbackError: {
    backgroundColor: Colors.criticalBg,
    borderColor: Colors.criticalBorder,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  feedbackTextSuccess: {
    color: '#047857',
  },
  feedbackTextWarning: {
    color: '#B45309',
  },
  feedbackTextError: {
    color: Colors.critical,
  },
  primaryBtn: {
    marginBottom: 10,
  },
  secondaryBtn: {
    marginBottom: 4,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.divider,
    marginVertical: 16,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
  },
  signOutBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
});
