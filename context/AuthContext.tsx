/**
 * CareBridge Mobile Authentication Context
 * Uses Firebase Auth directly against carebridge-90059 with strict role verification.
 *
 * Security policies:
 * - Patient-side roles ('patient', 'patientAttendant', 'patient_attendant', 'attendant'):
 *     1. Strict password validation enforced during registration.
 *     2. Firebase email verification required before accessing the Patient Dashboard.
 * - Admin & Healthcare Provider roles:
 *     Bypass patient password restrictions and email verification completely.
 */

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  sendEmailVerification,
  reload,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db, isFirebaseConfigured } from '../configuration/firebase';
import type { UserProfile, UserRole } from '../types';
import {
  isPatientAuthRole,
  validatePatientPassword,
} from '../utils/passwordValidation';

const CACHED_USER_KEY = 'carebridge_mobile_cached_user_v1';
const SOS_BACKGROUND_EMAIL = 'emergency.sos@carebridge.org';

export interface SignupParams {
  email: string;
  pass: string;
  confirmPassword?: string;
  displayName: string;
  role: UserRole;
  phone?: string;
  city?: string;
  state?: string;
  address?: string;
  hospitalAffiliation?: string;
  licenseNumber?: string;
}

export interface SignupResult {
  success: boolean;
  error?: string;
  requiresEmailVerification?: boolean;
}

export interface EmailVerificationCheckResult {
  verified: boolean;
  error?: string;
}

export interface ResendVerificationResult {
  success: boolean;
  alreadyVerified?: boolean;
  rateLimited?: boolean;
  error?: string;
}

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  pendingVerificationUser: UserProfile | null;
  verificationNotice: string | null;
  loading: boolean;
  error: string | null;
  login: (email: string, pass: string) => Promise<boolean>;
  signup: (params: SignupParams) => Promise<SignupResult>;
  checkEmailVerification: () => Promise<EmailVerificationCheckResult>;
  resendVerificationEmail: () => Promise<ResendVerificationResult>;
  cancelPendingVerification: () => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};

async function fetchUserProfileFromFirestore(uid: string): Promise<UserProfile | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return null;
  } catch (err) {
    console.error('[CareBridge Auth] Failed fetching user profile from Firestore:', err);
    return null;
  }
}

async function ensureProviderDirectoryDocument(profile: UserProfile): Promise<void> {
  if (!db) return;
  const now = new Date().toISOString();
  try {
    if (profile.role === 'hospital') {
      const snap = await getDoc(doc(db, 'hospitalProfiles', profile.uid));
      if (!snap.exists()) {
        await setDoc(doc(db, 'hospitalProfiles', profile.uid), {
          uid: profile.uid,
          hospitalName: profile.displayName || 'Hospital Facility',
          registrationNumber: profile.licenseNumber || 'REG-' + Date.now().toString().slice(-6),
          departments: ['Emergency Trauma', 'General Medicine'],
          totalBeds: 50,
          availableBeds: 0,
          totalICU: 10,
          availableICU: 0,
          totalVentilators: 5,
          availableVentilators: 0,
          contactNumber: profile.phone || '+91 800 000 0000',
          operatingHours: '24/7',
          city: profile.city || 'Hubballi',
          state: profile.state || 'Karnataka',
          address: profile.address || 'Medical Facility Address',
          isVerified: Boolean(profile.isVerified),
          lastUpdated: now,
        });
      }
    } else if (profile.role === 'bloodBank') {
      const snap = await getDoc(doc(db, 'bloodBankProfiles', profile.uid));
      if (!snap.exists()) {
        await setDoc(doc(db, 'bloodBankProfiles', profile.uid), {
          uid: profile.uid,
          bankName: profile.displayName || 'Blood Bank Facility',
          licenseNumber: profile.licenseNumber || 'BB-' + Date.now().toString().slice(-6),
          inventory: {
            'A+': 0,
            'A-': 0,
            'B+': 0,
            'B-': 0,
            'AB+': 0,
            'AB-': 0,
            'O+': 0,
            'O-': 0,
          },
          contactNumber: profile.phone || '+91 800 000 0000',
          city: profile.city || 'Hubballi',
          state: profile.state || 'Karnataka',
          address: profile.address || 'Blood Bank Address',
          isVerified: Boolean(profile.isVerified),
          lastUpdated: now,
        });
      }
    } else if (profile.role === 'oxygenProvider') {
      const snap = await getDoc(doc(db, 'oxygenProfiles', profile.uid));
      if (!snap.exists()) {
        await setDoc(doc(db, 'oxygenProfiles', profile.uid), {
          uid: profile.uid,
          providerName: profile.displayName || 'Oxygen Supplier',
          licenseNumber: profile.licenseNumber || 'OX-' + Date.now().toString().slice(-6),
          cylindersAvailable: 0,
          concentratorsAvailable: 0,
          deliveryAvailable: true,
          contactNumber: profile.phone || '+91 800 000 0000',
          city: profile.city || 'Hubballi',
          state: profile.state || 'Karnataka',
          address: profile.address || 'Oxygen Depot Address',
          isVerified: Boolean(profile.isVerified),
          lastUpdated: now,
        });
      }
    } else if (profile.role === 'ambulanceProvider') {
      const snap = await getDoc(doc(db, 'ambulanceProfiles', profile.uid));
      if (!snap.exists()) {
        await setDoc(doc(db, 'ambulanceProfiles', profile.uid), {
          uid: profile.uid,
          providerName: profile.displayName || 'Ambulance Service',
          licenseNumber: profile.licenseNumber || 'AMB-' + Date.now().toString().slice(-6),
          contactNumber: profile.phone || '+91 800 000 0000',
          vehicles: [
            {
              vehicleId: 'KA-25-AMB-001',
              vehicleType: 'ALS',
              driverName: 'On-Duty Driver',
              driverPhone: profile.phone || '+91 98451 00000',
              isAvailable: true,
              currentStatus: 'idle',
            },
          ],
          city: profile.city || 'Hubballi',
          state: profile.state || 'Karnataka',
          address: profile.address || 'Ambulance Fleet Station',
          isVerified: Boolean(profile.isVerified),
          lastUpdated: now,
        });
      }
    }
  } catch (err) {
    console.warn('[CareBridge Auth] Failed syncing provider directory document:', err);
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [pendingVerificationUser, setPendingVerificationUser] = useState<UserProfile | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(isFirebaseConfigured && auth));
  const [error, setError] = useState<string | null>(null);

  // Prevent onAuthStateChanged from racing with signup() / login() while Firestore profile & email verification are being resolved
  const isSigningUpRef = useRef(false);
  const isLoggingInRef = useRef(false);
  // Prevent concurrent duplicate email verification checks (e.g., rapid focus + AppState + button tap)
  const checkingVerificationRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    // Optimistically load cached session ONLY for non-patient roles (Admin & Providers).
    // Patient roles must always pass live Firebase emailVerified verification before entering the dashboard.
    const loadCached = async () => {
      try {
        const cached = await AsyncStorage.getItem(CACHED_USER_KEY);
        if (cached && mounted) {
          const user = JSON.parse(cached) as UserProfile;
          if (!isPatientAuthRole(user?.role)) {
            setCurrentUser(user);
          }
        }
      } catch {
        // Ignore cache read errors
      }
    };
    loadCached();

    if (!isFirebaseConfigured || !auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!mounted) return;
      if (isSigningUpRef.current || isLoggingInRef.current) {
        return;
      }

      if (!fbUser) {
        setFirebaseUser(null);
        setCurrentUser(null);
        setPendingVerificationUser(null);
        setVerificationNotice(null);
        await AsyncStorage.removeItem(CACHED_USER_KEY);
        setLoading(false);
        return;
      }

      // Do not hijack UI navigation, email verification, or sign out the background SOS dispatch session
      if (fbUser.email?.toLowerCase() === SOS_BACKGROUND_EMAIL || fbUser.isAnonymous) {
        setLoading(false);
        return;
      }

      setFirebaseUser(fbUser);
      try {
        let profile = await fetchUserProfileFromFirestore(fbUser.uid);

        // Admin fallback if doc is missing but email is the authorized admin
        if (!profile && fbUser.email?.toLowerCase() === 'admin123@gmail.com') {
          profile = {
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: 'Central Emergency Coordinator',
            role: 'admin',
            city: 'Hubballi',
            state: 'Karnataka',
            isVerified: true,
            isActive: true,
            profileComplete: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          if (db) {
            await setDoc(doc(db, 'users', fbUser.uid), profile, { merge: true }).catch(() => {});
          }
        }

        if (!mounted) return;

        if (!profile) {
          await signOut(auth);
          setCurrentUser(null);
          setPendingVerificationUser(null);
          setVerificationNotice(null);
          await AsyncStorage.removeItem(CACHED_USER_KEY);
          setError('Account profile not found in database. Please sign up again.');
          setLoading(false);
          return;
        }

        if (!profile.isActive) {
          await signOut(auth);
          setCurrentUser(null);
          setPendingVerificationUser(null);
          setVerificationNotice(null);
          await AsyncStorage.removeItem(CACHED_USER_KEY);
          setError('This account has been deactivated by the administrator.');
          setLoading(false);
          return;
        }

        // Patient-only email verification enforcement on session restoration
        if (isPatientAuthRole(profile.role)) {
          try {
            await reload(fbUser);
          } catch (reloadErr) {
            console.warn('[CareBridge Auth] Could not reload Firebase user on session restore:', reloadErr);
          }

          if (!mounted) return;

          const latestUser = auth.currentUser ?? fbUser;
          setFirebaseUser(latestUser);

          if (!latestUser.emailVerified) {
            setCurrentUser(null);
            setPendingVerificationUser(profile);
            setVerificationNotice(
              'Please verify your email address before accessing your Patient Dashboard.'
            );
            setError(null);
            await AsyncStorage.removeItem(CACHED_USER_KEY);
            setLoading(false);
            return;
          }

          // Patient email is verified — grant dashboard access
          setPendingVerificationUser(null);
          setVerificationNotice(null);
          setCurrentUser(profile);
          await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(profile));
          setError(null);
          setLoading(false);
          return;
        }

        // Admin & Healthcare Providers bypass email verification completely
        await ensureProviderDirectoryDocument(profile);
        if (!mounted) return;
        setPendingVerificationUser(null);
        setVerificationNotice(null);
        setCurrentUser(profile);
        await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(profile));
        setError(null);
      } catch (err) {
        console.error('[CareBridge Auth] State change error:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const login = async (email: string, pass: string): Promise<boolean> => {
    setError(null);
    setVerificationNotice(null);
    const normalizedEmail = email.trim().toLowerCase();

    if (!isFirebaseConfigured || !auth) {
      setError('Firebase is not properly configured.');
      return false;
    }

    isLoggingInRef.current = true;
    try {
      const cred = await signInWithEmailAndPassword(auth, normalizedEmail, pass);
      const uid = cred.user.uid;
      let userProfile = await fetchUserProfileFromFirestore(uid);

      if (!userProfile && normalizedEmail === 'admin123@gmail.com') {
        userProfile = {
          uid,
          email: normalizedEmail,
          displayName: 'Central Emergency Coordinator',
          role: 'admin',
          city: 'Hubballi',
          state: 'Karnataka',
          isVerified: true,
          isActive: true,
          profileComplete: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (db) {
          await setDoc(doc(db, 'users', uid), userProfile, { merge: true }).catch(() => {});
        }
      }

      if (!userProfile) {
        await signOut(auth);
        setCurrentUser(null);
        setPendingVerificationUser(null);
        setError('User account exists in auth, but profile record is missing in Firestore.');
        return false;
      }

      if (!userProfile.isActive) {
        await signOut(auth);
        setCurrentUser(null);
        setPendingVerificationUser(null);
        setError('Your account has been deactivated. Please contact the emergency coordinator.');
        return false;
      }

      // Patient-only email verification check on login
      if (isPatientAuthRole(userProfile.role)) {
        try {
          await reload(cred.user);
        } catch (reloadErr) {
          console.warn('[CareBridge Auth] Could not reload Firebase user during login:', reloadErr);
        }

        const latestUser = auth.currentUser ?? cred.user;
        setFirebaseUser(latestUser);

        if (!latestUser.emailVerified) {
          setCurrentUser(null);
          setPendingVerificationUser(userProfile);
          setVerificationNotice(
            'Please verify your email address before accessing your Patient Dashboard. Check your inbox or resend the verification email below.'
          );
          await AsyncStorage.removeItem(CACHED_USER_KEY);
          setError(null);
          return false;
        }

        setPendingVerificationUser(null);
        setVerificationNotice(null);
        setCurrentUser(userProfile);
        await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(userProfile));
        return true;
      }

      // Admin and Healthcare Providers bypass email verification
      setPendingVerificationUser(null);
      setVerificationNotice(null);
      setFirebaseUser(cred.user);
      setCurrentUser(userProfile);
      await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(userProfile));
      return true;
    } catch (err: any) {
      let message = 'Invalid email or password. Please verify your credentials.';
      if (err?.code === 'auth/user-not-found') {
        message = 'No account found with this email address. Please sign up first.';
      } else if (err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential') {
        message = 'Incorrect email or password. Please check your credentials and try again.';
      } else if (err?.code === 'auth/invalid-email') {
        message = 'Please enter a valid email address.';
      } else if (err?.code === 'auth/too-many-requests') {
        message = 'Too many failed login attempts. Please wait a few minutes or reset your password.';
      } else if (err?.code === 'auth/network-request-failed') {
        message = 'Network error. Please check your internet connection.';
      }
      setError(message);
      return false;
    } finally {
      isLoggingInRef.current = false;
    }
  };

  const signup = async (params: SignupParams): Promise<SignupResult> => {
    setError(null);
    setVerificationNotice(null);
    const normalizedEmail = params.email.trim().toLowerCase();

    // Prevent public Admin registration
    if (params.role === 'admin') {
      const msg =
        'Admin registration is restricted. Please sign in with authorized coordinator credentials.';
      setError(msg);
      return { success: false, error: msg };
    }

    // Patient-only password validation enforced BEFORE Firebase createUserWithEmailAndPassword
    const isPatientRole = isPatientAuthRole(params.role);
    if (isPatientRole) {
      const validation = validatePatientPassword(params.pass, params.confirmPassword);
      if (!validation.isValid) {
        const msg =
          validation.firstError || 'Password does not meet patient security requirements.';
        setError(msg);
        return { success: false, error: msg };
      }
    }

    if (!isFirebaseConfigured || !auth || !db) {
      const msg = 'Firebase is not properly configured.';
      setError(msg);
      return { success: false, error: msg };
    }

    isSigningUpRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, params.pass);
      const uid = cred.user.uid;
      const now = new Date().toISOString();

      const newProfile: UserProfile = {
        uid,
        email: normalizedEmail,
        displayName: params.displayName.trim(),
        role: params.role,
        phone: params.phone?.trim() || '',
        city: params.city?.trim() || 'Hubballi',
        state: params.state?.trim() || 'Karnataka',
        address: params.address?.trim() || '',
        isVerified: isPatientRole,
        isActive: true,
        profileComplete: true,
        createdAt: now,
        updatedAt: now,
        ...(params.hospitalAffiliation ? { hospitalAffiliation: params.hospitalAffiliation.trim() } : {}),
        ...(params.licenseNumber ? { licenseNumber: params.licenseNumber.trim() } : {}),
      };

      // Save to Firestore users collection
      await setDoc(doc(db, 'users', uid), newProfile);

      // Patient-only email verification flow
      if (isPatientRole) {
        let notice =
          'We sent a verification link to your email address. Please verify your email before accessing your Patient Dashboard.';
        try {
          await sendEmailVerification(cred.user);
        } catch (verifyErr: any) {
          console.warn('[CareBridge Auth] Failed to send initial verification email:', verifyErr);
          if (verifyErr?.code === 'auth/too-many-requests') {
            notice =
              'Your account was created, but too many verification emails were requested recently. Please wait a moment and tap "Resend Verification Email".';
          } else {
            notice =
              'Your account was created, but we could not send the verification email automatically. Please tap "Resend Verification Email" below.';
          }
        }

        // Do NOT grant dashboard access until emailVerified === true
        await AsyncStorage.removeItem(CACHED_USER_KEY);
        setFirebaseUser(cred.user);
        setCurrentUser(null);
        setPendingVerificationUser(newProfile);
        setVerificationNotice(notice);
        setError(null);
        return { success: true, requiresEmailVerification: true };
      }

      // Initialize provider profiles automatically if provider signs up (bypass email verification)
      await ensureProviderDirectoryDocument(newProfile);

      setPendingVerificationUser(null);
      setVerificationNotice(null);
      setFirebaseUser(cred.user);
      setCurrentUser(newProfile);
      await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(newProfile));

      return { success: true };
    } catch (err: any) {
      let msg = 'Registration failed. Please try again.';
      if (err?.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please sign in instead.';
      } else if (err?.code === 'auth/weak-password') {
        msg = 'Password is too weak. Please choose a stronger password.';
      } else if (err?.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      }
      setError(msg);
      return { success: false, error: msg };
    } finally {
      isSigningUpRef.current = false;
    }
  };

  const checkEmailVerification = async (): Promise<EmailVerificationCheckResult> => {
    if (checkingVerificationRef.current) {
      return { verified: false };
    }

    const activeUser = auth?.currentUser ?? firebaseUser;
    if (!activeUser) {
      return {
        verified: false,
        error: 'Your session has expired. Please sign in again to continue.',
      };
    }

    checkingVerificationRef.current = true;
    try {
      await reload(activeUser);
      const refreshedUser = auth?.currentUser ?? activeUser;
      setFirebaseUser(refreshedUser);

      if (refreshedUser.emailVerified) {
        let profile = pendingVerificationUser;
        if (!profile) {
          profile = await fetchUserProfileFromFirestore(refreshedUser.uid);
        }

        if (!profile) {
          return {
            verified: false,
            error: 'Account profile could not be loaded. Please sign in again.',
          };
        }

        setPendingVerificationUser(null);
        setVerificationNotice(null);
        setError(null);
        setCurrentUser(profile);
        await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(profile));
        return { verified: true };
      }

      return { verified: false };
    } catch (err: any) {
      if (err?.code === 'auth/network-request-failed') {
        return {
          verified: false,
          error: 'Network error while checking verification status. Please check your connection.',
        };
      }
      return {
        verified: false,
        error: 'Unable to check verification status right now. Please try again.',
      };
    } finally {
      checkingVerificationRef.current = false;
    }
  };

  const resendVerificationEmail = async (): Promise<ResendVerificationResult> => {
    const activeUser = auth?.currentUser ?? firebaseUser;
    if (!activeUser) {
      return {
        success: false,
        error: 'Your session has expired. Please sign in again to request a verification email.',
      };
    }

    try {
      // Check if user already verified before resending
      try {
        await reload(activeUser);
        const refreshedUser = auth?.currentUser ?? activeUser;
        if (refreshedUser.emailVerified) {
          const profile =
            pendingVerificationUser || (await fetchUserProfileFromFirestore(refreshedUser.uid));
          if (profile) {
            setPendingVerificationUser(null);
            setVerificationNotice(null);
            setError(null);
            setCurrentUser(profile);
            await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(profile));
            return { success: true, alreadyVerified: true };
          }
        }
      } catch {
        // Proceed with resend attempt if reload check fails
      }

      await sendEmailVerification(activeUser);
      return { success: true };
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') {
        return {
          success: false,
          rateLimited: true,
          error:
            'Too many verification emails requested. Please wait a few minutes and check your inbox or spam folder.',
        };
      }
      if (err?.code === 'auth/network-request-failed') {
        return {
          success: false,
          error: 'Network error. Please check your internet connection and try again.',
        };
      }
      return {
        success: false,
        error: err?.message || 'Failed to resend verification email. Please try again shortly.',
      };
    }
  };

  const cancelPendingVerification = async (): Promise<void> => {
    try {
      if (auth) {
        await signOut(auth);
      }
    } catch (err) {
      console.error('[CareBridge Auth] Sign out error during cancel verification:', err);
    } finally {
      setPendingVerificationUser(null);
      setVerificationNotice(null);
      setCurrentUser(null);
      setFirebaseUser(null);
      setError(null);
      await AsyncStorage.removeItem(CACHED_USER_KEY);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      if (auth) {
        await signOut(auth);
      }
    } catch (err) {
      console.error('[CareBridge Auth] Sign out error:', err);
    } finally {
      setCurrentUser(null);
      setPendingVerificationUser(null);
      setVerificationNotice(null);
      setFirebaseUser(null);
      setError(null);
      await AsyncStorage.removeItem(CACHED_USER_KEY);
    }
  };

  const resetPassword = async (email: string) => {
    if (!auth) return { success: false, error: 'Firebase auth not configured.' };
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return { success: true };
    } catch (err: any) {
      let msg = 'Failed to send password reset email.';
      if (err?.code === 'auth/user-not-found') {
        msg = 'No account found with that email address.';
      } else if (err?.code === 'auth/invalid-email') {
        msg = 'Invalid email format.';
      }
      return { success: false, error: msg };
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        pendingVerificationUser,
        verificationNotice,
        loading,
        error,
        login,
        signup,
        checkEmailVerification,
        resendVerificationEmail,
        cancelPendingVerification,
        logout,
        resetPassword,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
