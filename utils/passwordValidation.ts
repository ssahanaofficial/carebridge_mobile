/**
 * Patient-Only Password Validation Helper
 *
 * Applies strict password rules ONLY during registration for patient-side roles:
 *   - 'patient'
 *   - 'patientAttendant'
 *   - 'patient_attendant'
 *   - 'attendant'
 *
 * Admin and Healthcare Provider accounts are intentionally exempt.
 */

export const PATIENT_AUTH_ROLES = [
  'patient',
  'patientAttendant',
  'patient_attendant',
  'attendant',
] as const;

export type PatientAuthRole = (typeof PATIENT_AUTH_ROLES)[number];

const NORMALIZED_PATIENT_ROLES = new Set(
  PATIENT_AUTH_ROLES.map((r) => r.toLowerCase())
);

/**
 * Returns true if the given role belongs to the patient-side registration/auth group.
 */
export function isPatientAuthRole(role?: string | null): boolean {
  if (!role || typeof role !== 'string') return false;
  return NORMALIZED_PATIENT_ROLES.has(role.trim().toLowerCase());
}

export type PasswordRuleKey =
  | 'length'
  | 'lowercase'
  | 'uppercase'
  | 'special'
  | 'noSpaces'
  | 'match';

export interface PasswordRuleResult {
  key: PasswordRuleKey;
  label: string;
  passed: boolean;
  errorMessage: string;
}

export interface PatientPasswordValidationResult {
  isValid: boolean;
  passwordOnlyValid: boolean;
  checks: Record<PasswordRuleKey, boolean>;
  rules: PasswordRuleResult[];
  errors: string[];
  firstError: string | null;
}

/**
 * Validates a patient password (and optional confirmation password) against all 6 policy rules:
 * 1. Length: 8–12 characters
 * 2. At least one lowercase letter (a–z)
 * 3. At least one uppercase letter (A–Z)
 * 4. At least one special character (non-alphanumeric, non-whitespace, e.g. @#$%!)
 * 5. No whitespace characters
 * 6. Confirm Password matches Password (when confirmPassword is provided)
 */
export function validatePatientPassword(
  password: string,
  confirmPassword?: string
): PatientPasswordValidationResult {
  const pwd = password ?? '';
  const hasLength = pwd.length >= 8 && pwd.length <= 12;
  const hasLowercase = /[a-z]/.test(pwd);
  const hasUppercase = /[A-Z]/.test(pwd);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(pwd);
  const hasNoSpaces = pwd.length > 0 && !/\s/.test(pwd);

  const checkConfirm = confirmPassword !== undefined;
  const passwordsMatch = checkConfirm
    ? pwd.length > 0 && confirmPassword === pwd
    : true;

  const rules: PasswordRuleResult[] = [
    {
      key: 'length',
      label: '8–12 characters',
      passed: hasLength,
      errorMessage: 'Password must be between 8 and 12 characters long.',
    },
    {
      key: 'lowercase',
      label: 'Lowercase (a–z)',
      passed: hasLowercase,
      errorMessage: 'Password must include at least one lowercase letter (a–z).',
    },
    {
      key: 'uppercase',
      label: 'Uppercase (A–Z)',
      passed: hasUppercase,
      errorMessage: 'Password must include at least one uppercase letter (A–Z).',
    },
    {
      key: 'special',
      label: 'Special char (@#$%!)',
      passed: hasSpecial,
      errorMessage: 'Password must include at least one special character (e.g., @, #, $, %, !).',
    },
    {
      key: 'noSpaces',
      label: 'No spaces',
      passed: hasNoSpaces,
      errorMessage: 'Password must not contain spaces.',
    },
    {
      key: 'match',
      label: 'Passwords match',
      passed: passwordsMatch,
      errorMessage: 'Passwords do not match. Please re-enter to confirm.',
    },
  ];

  const activeRules = checkConfirm ? rules : rules.filter((r) => r.key !== 'match');
  const errors = activeRules.filter((r) => !r.passed).map((r) => r.errorMessage);
  const passwordOnlyValid =
    hasLength && hasLowercase && hasUppercase && hasSpecial && hasNoSpaces;
  const isValid = checkConfirm ? passwordOnlyValid && passwordsMatch : passwordOnlyValid;

  return {
    isValid,
    passwordOnlyValid,
    checks: {
      length: hasLength,
      lowercase: hasLowercase,
      uppercase: hasUppercase,
      special: hasSpecial,
      noSpaces: hasNoSpaces,
      match: passwordsMatch,
    },
    rules,
    errors,
    firstError: errors[0] ?? null,
  };
}
