import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { CareBridgeLogoIcon } from '../../components/common/Icons';
import { Colors } from '../../constants/colors';
import { Button } from '../../components/common/Button';
import { Input, type InputValidationState } from '../../components/common/Input';
import { Card } from '../../components/common/Card';
import type { UserRole } from '../../types';
import {
  isPatientAuthRole,
  validatePatientPassword,
  type PasswordRuleKey,
} from '../../utils/passwordValidation';
import {
  Mail,
  Lock,
  User,
  Phone,
  MapPin,
  AlertCircle,
  Eye,
  EyeOff,
  Building2,
  Droplet,
  Wind,
  Truck,
  Stethoscope,
  Users,
  Circle,
  CheckCircle2,
  XCircle,
} from 'lucide-react-native';

const REGISTRATION_ROLES: {
  id: UserRole;
  label: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'patient',
    label: 'Patient',
    desc: 'Request emergency resources',
    icon: <User size={16} color={Colors.primary} />,
  },
  {
    id: 'patientAttendant',
    label: 'Attendant',
    desc: 'Manage family cases',
    icon: <Users size={16} color={Colors.cyan} />,
  },
  {
    id: 'hospital',
    label: 'Hospital',
    desc: 'Beds & ICU inventory',
    icon: <Building2 size={16} color={Colors.navy} />,
  },
  {
    id: 'bloodBank',
    label: 'Blood Bank',
    desc: 'Blood stock & dispatch',
    icon: <Droplet size={16} color={Colors.critical} />,
  },
  {
    id: 'oxygenProvider',
    label: 'Oxygen Depot',
    desc: 'Cylinders & supply',
    icon: <Wind size={16} color={Colors.teal} />,
  },
  {
    id: 'ambulanceProvider',
    label: 'Ambulance',
    desc: 'Emergency fleet',
    icon: <Truck size={16} color={Colors.emergency} />,
  },
  {
    id: 'doctor',
    label: 'Doctor',
    desc: 'Attending physician',
    icon: <Stethoscope size={16} color={Colors.success} />,
  },
];

export default function SignupScreen() {
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const { signup, error, clearError } = useAuth();

  const [selectedRole, setSelectedRole] = useState<UserRole>('patient');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Hubballi');
  const [address, setAddress] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Progressive disclosure state for patient-only password validation
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [confirmFocused, setConfirmFocused] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [hasInteractedPassword, setHasInteractedPassword] = useState(false);

  const isPatientRole = isPatientAuthRole(selectedRole);
  const isProvider = !isPatientRole;

  const patientPasswordValidation = useMemo(
    () => validatePatientPassword(password, confirmPassword),
    [password, confirmPassword]
  );

  const showPatientRequirements =
    isPatientRole && (passwordFocused || confirmFocused || hasInteractedPassword);

  const isSubmitDisabled =
    loading || (isPatientRole && !patientPasswordValidation.isValid);

  const passwordBorderState: InputValidationState = useMemo(() => {
    if (!isPatientRole || !passwordTouched) return 'default';
    if (patientPasswordValidation.passwordOnlyValid) return 'valid';
    if (password.length > 12 || /\s/.test(password)) return 'error';
    return 'warning';
  }, [isPatientRole, passwordTouched, patientPasswordValidation.passwordOnlyValid, password]);

  const confirmBorderState: InputValidationState = useMemo(() => {
    if (!isPatientRole || !confirmTouched) return 'default';
    if (patientPasswordValidation.checks.match) return 'valid';
    return 'error';
  }, [isPatientRole, confirmTouched, patientPasswordValidation.checks.match]);

  const getRuleVisualState = (
    key: PasswordRuleKey,
    passed: boolean
  ): 'untouched' | 'passed' | 'failed' => {
    if (key === 'match') {
      if (!confirmTouched) return 'untouched';
      return passed ? 'passed' : 'failed';
    }
    if (!passwordTouched) return 'untouched';
    return passed ? 'passed' : 'failed';
  };

  const useThreeColumnGrid = screenWidth >= 540;

  const handleSignup = async () => {
    setLocalError(null);
    clearError();

    if (!displayName.trim()) {
      setLocalError('Please enter your full name or facility name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (isPatientRole) {
      setHasInteractedPassword(true);
      setPasswordTouched(true);
      setConfirmTouched(true);
      if (!patientPasswordValidation.isValid) {
        setLocalError(
          patientPasswordValidation.firstError ||
            'Please ensure your password meets all requirements.'
        );
        return;
      }
    } else {
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match. Please verify.');
        return;
      }
    }

    setLoading(true);
    const res = await signup({
      email: email.trim(),
      pass: password,
      confirmPassword,
      displayName: displayName.trim(),
      role: selectedRole,
      phone: phone.trim(),
      city: city.trim() || 'Hubballi',
      state: 'Karnataka',
      address: address.trim(),
      licenseNumber: licenseNumber.trim() || undefined,
    });
    setLoading(false);

    if (!res.success && res.error) {
      setLocalError(res.error);
      return;
    }

    if (res.success && res.requiresEmailVerification) {
      router.replace('/(auth)/verify-email');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <CareBridgeLogoIcon size={48} />
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>
              Join the CareBridge emergency response network
            </Text>
          </View>

          <Card style={styles.formCard}>
            {/* Error Banner */}
            {(localError || error) && (
              <View style={styles.errorBox}>
                <AlertCircle size={16} color={Colors.critical} />
                <Text style={styles.errorText}>{localError || error}</Text>
              </View>
            )}

            {/* Role Selector */}
            <Text style={styles.sectionLabel}>Account Type / Role</Text>
            <View style={styles.rolesGrid}>
              {REGISTRATION_ROLES.map((r) => {
                const isSelected = selectedRole === r.id;
                return (
                  <TouchableOpacity
                    key={r.id}
                    onPress={() => {
                      setSelectedRole(r.id);
                      setLocalError(null);
                    }}
                    style={[
                      styles.roleChip,
                      isSelected ? styles.roleChipActive : null,
                    ]}
                  >
                    <View style={styles.roleChipIcon}>{r.icon}</View>
                    <View style={styles.roleChipTextCol}>
                      <Text
                        style={[
                          styles.roleChipLabel,
                          isSelected ? styles.roleChipLabelActive : null,
                        ]}
                      >
                        {r.label}
                      </Text>
                      <Text style={styles.roleChipDesc} numberOfLines={1}>
                        {r.desc}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.divider} />

            {/* Basic Info Inputs */}
            <Input
              label={isProvider ? 'Facility / Organization Name' : 'Full Legal Name'}
              placeholder={isProvider ? 'e.g. City General Hospital' : 'e.g. Rajesh Kumar'}
              value={displayName}
              onChangeText={setDisplayName}
              leftIcon={<User size={16} color={Colors.textMuted} />}
              required
            />

            <Input
              label="Email Address"
              placeholder="name@domain.com"
              value={email}
              onChangeText={(val) => {
                setEmail(val);
                setLocalError(null);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              leftIcon={<Mail size={16} color={Colors.textMuted} />}
              required
            />

            <Input
              label="Phone Number"
              placeholder="+91 98765 43210"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              leftIcon={<Phone size={16} color={Colors.textMuted} />}
            />

            <View style={styles.rowInputs}>
              <Input
                label="City"
                placeholder="Hubballi"
                value={city}
                onChangeText={setCity}
                containerStyle={{ flex: 1, marginRight: 8 }}
                leftIcon={<MapPin size={15} color={Colors.textMuted} />}
              />
              {isProvider && (
                <Input
                  label="License / Reg No."
                  placeholder="REG-12345"
                  value={licenseNumber}
                  onChangeText={setLicenseNumber}
                  containerStyle={{ flex: 1 }}
                />
              )}
            </View>

            <Input
              label="Street Address"
              placeholder="Location details for dispatch"
              value={address}
              onChangeText={setAddress}
              leftIcon={<MapPin size={16} color={Colors.textMuted} />}
            />

            {/* Password Inputs */}
            <Input
              label="Password"
              placeholder="Enter password"
              value={password}
              onFocus={() => {
                setPasswordFocused(true);
                setHasInteractedPassword(true);
              }}
              onBlur={() => setPasswordFocused(false)}
              onChangeText={(val) => {
                setPassword(val);
                setHasInteractedPassword(true);
                if (val.length > 0) {
                  setPasswordTouched(true);
                } else {
                  setPasswordTouched(false);
                }
                setLocalError(null);
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              validationState={passwordBorderState}
              leftIcon={<Lock size={16} color={Colors.textMuted} />}
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff size={18} color={Colors.textMuted} />
                  ) : (
                    <Eye size={18} color={Colors.textMuted} />
                  )}
                </TouchableOpacity>
              }
              required
            />

            <Input
              label="Confirm Password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onFocus={() => {
                setConfirmFocused(true);
                setHasInteractedPassword(true);
              }}
              onBlur={() => setConfirmFocused(false)}
              onChangeText={(val) => {
                setConfirmPassword(val);
                setHasInteractedPassword(true);
                if (val.length > 0) {
                  setConfirmTouched(true);
                } else {
                  setConfirmTouched(false);
                }
                setLocalError(null);
              }}
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              autoCorrect={false}
              validationState={confirmBorderState}
              leftIcon={<Lock size={16} color={Colors.textMuted} />}
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword((prev) => !prev)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} color={Colors.textMuted} />
                  ) : (
                    <Eye size={18} color={Colors.textMuted} />
                  )}
                </TouchableOpacity>
              }
              required
            />

            {/* Progressive Patient-Only Password Requirements Panel */}
            {showPatientRequirements && (
              patientPasswordValidation.isValid ? (
                <View style={styles.passwordMetRow}>
                  <CheckCircle2 size={15} color="#16A34A" />
                  <Text style={styles.passwordMetText}>
                    Password meets all requirements
                  </Text>
                </View>
              ) : (
                <View style={styles.requirementsPanel}>
                  <Text style={styles.requirementsHeader}>Password requirements</Text>
                  <View style={styles.requirementsGrid}>
                    {patientPasswordValidation.rules.map((rule) => {
                      const state = getRuleVisualState(rule.key, rule.passed);
                      return (
                        <View
                          key={rule.key}
                          style={[
                            styles.requirementItem,
                            useThreeColumnGrid
                              ? styles.requirementItemThreeCol
                              : styles.requirementItemTwoCol,
                          ]}
                        >
                          {state === 'passed' ? (
                            <CheckCircle2 size={13} color="#16A34A" />
                          ) : state === 'failed' ? (
                            <XCircle size={13} color="#DC2626" />
                          ) : (
                            <Circle size={13} color="#94A3B8" />
                          )}
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.requirementLabel,
                              state === 'passed'
                                ? styles.requirementLabelPassed
                                : state === 'failed'
                                ? styles.requirementLabelFailed
                                : styles.requirementLabelUntouched,
                            ]}
                          >
                            {rule.label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )
            )}

            <Button
              title="Create Account"
              onPress={handleSignup}
              loading={loading}
              disabled={isSubmitDisabled}
              variant="primary"
              size="lg"
              style={{ marginTop: 10 }}
            />

            {/* Login link */}
            <View style={styles.loginRow}>
              <Text style={styles.loginText}>Already registered?</Text>
              <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
                <Text style={styles.loginLink}> Sign In</Text>
              </TouchableOpacity>
            </View>
          </Card>

          <Text style={styles.adminNote}>
            Notice: Emergency Coordinator (Admin) accounts cannot be created via public signup.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F3868',
    marginTop: 8,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  formCard: {
    padding: 20,
    borderRadius: 20,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.criticalBg,
    borderWidth: 1,
    borderColor: Colors.criticalBorder,
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
    gap: 8,
  },
  errorText: {
    color: Colors.critical,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  rolesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  roleChip: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  roleChipActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
    borderWidth: 1.5,
  },
  roleChipIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleChipTextCol: {
    flex: 1,
  },
  roleChipLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  roleChipLabelActive: {
    color: Colors.primary,
  },
  roleChipDesc: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.divider,
    marginVertical: 14,
  },
  rowInputs: {
    flexDirection: 'row',
  },
  requirementsPanel: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 10,
    marginTop: -2,
    marginBottom: 8,
  },
  requirementsHeader: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  requirementsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 6,
    columnGap: 6,
  },
  requirementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  requirementItemTwoCol: {
    width: '48.5%',
  },
  requirementItemThreeCol: {
    width: '32%',
  },
  requirementLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  requirementLabelUntouched: {
    color: '#64748B',
  },
  requirementLabelPassed: {
    color: '#15803D',
    fontWeight: '600',
  },
  requirementLabelFailed: {
    color: '#DC2626',
    fontWeight: '600',
  },
  passwordMetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: -2,
    marginBottom: 8,
  },
  passwordMetText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803D',
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 18,
  },
  loginText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  loginLink: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  adminNote: {
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 16,
    paddingHorizontal: 20,
  },
});
