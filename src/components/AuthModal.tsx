import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  User as UserIcon,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Gift,
  Smartphone,
  Phone,
  ChevronDown,
  Eye,
  EyeOff,
  UserCheck,
  Key,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  db,
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
} from '../firebase';
import { UserAccount } from '../types';
import { getPhoneVariants, resolveEffectiveUserRole } from '../lib/subAdminUtils';
import { persistActiveSessionAcrossDevices } from '../services/deviceSyncService';
import {
  authFetch,
  setInMemorySessionToken,
  exchangeFirebaseUserForServerSession,
} from '../lib/authSession';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'signin' | 'signup' | 'reset_secret';
  targetTabLabel?: string;
  mandatory?: boolean;
  onPhoneAuthSuccess?: (account: UserAccount) => void;
  onAuthSuccessNavigate?: () => void;
}

export const COUNTRY_CODES = [
  { code: '+237', country: 'Cameroun 🇨🇲', flag: '🇨🇲' },
  { code: '+225', country: "Côte d'Ivoire 🇨🇮", flag: '🇨🇮' },
  { code: '+221', country: 'Sénégal 🇸🇳', flag: '🇸🇳' },
  { code: '+243', country: 'RDC 🇨🇩', flag: '🇨🇩' },
  { code: '+229', country: 'Bénin 🇧🇯', flag: '🇧🇯' },
  { code: '+228', country: 'Togo 🇹🇬', flag: '🇹🇬' },
  { code: '+223', country: 'Mali 🇲🇱', flag: '🇲🇱' },
  { code: '+226', country: 'Burkina Faso 🇧🇫', flag: '🇧🇫' },
  { code: '+241', country: 'Gabon 🇬🇦', flag: '🇬🇦' },
  { code: '+242', country: 'Congo 🇨🇬', flag: '🇨🇬' },
  { code: '+235', country: 'Tchad 🇹🇩', flag: '🇹🇩' },
  { code: '+236', country: 'Centrafrique 🇨🇫', flag: '🇨🇫' },
  { code: '+227', country: 'Niger 🇳🇪', flag: '🇳🇪' },
  { code: '+224', country: 'Guinée 🇬🇳', flag: '🇬🇳' },
  { code: '+33', country: 'France 🇫🇷', flag: '🇫🇷' },
  { code: '+1', country: 'USA / Canada 🇺🇸', flag: '🇺🇸' },
];

/**
 * Normalizes any phone number input to standard international digits
 * and generates the internal secure credential identifier.
 */
export const normalizePhoneAuth = (rawPhone: string, countryCode: string = '+237') => {
  let digits = rawPhone.replace(/\D/g, '');
  const ccDigits = countryCode.replace(/\D/g, '');

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (!digits.startsWith(ccDigits)) {
    digits = `${ccDigits}${digits}`;
  }

  const fullInternational = `+${digits}`;
  const internalEmail = `phone_${digits}@thiboost.user`;

  return {
    fullInternational,
    cleanDigits: digits,
    internalEmail,
  };
};

const PHONE_GUARD_STORAGE_KEY = 'tb_p_v2';
const PHONE_GUARD_MAX_ATTEMPTS = 3;
const PHONE_GUARD_BLOCK_MS = 24 * 60 * 60 * 1000;

const readLocalPhoneGuard = (variants: string[]): { attempts: number; lockedUntil: number } => {
  try {
    const raw = localStorage.getItem(PHONE_GUARD_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const map = JSON.parse(raw) as Record<string, { c?: number; u?: number }>;
    if (!map || typeof map !== 'object') return { attempts: 0, lockedUntil: 0 };

    const now = Date.now();
    let maxAttempts = 0;
    let maxLockedUntil = 0;
    let mutated = false;

    for (const v of variants) {
      const entry = map[v];
      if (!entry) continue;
      const u = Number(entry.u || 0);
      const c = Number(entry.c || 0);
      if (u > 0 && now >= u) {
        delete map[v];
        mutated = true;
      } else {
        if (c > maxAttempts) maxAttempts = c;
        if (u > maxLockedUntil) maxLockedUntil = u;
      }
    }

    if (mutated) {
      localStorage.setItem(PHONE_GUARD_STORAGE_KEY, JSON.stringify(map));
    }
    return { attempts: maxAttempts, lockedUntil: maxLockedUntil };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
};

const writeLocalPhoneGuard = (variants: string[], attempts: number, lockedUntil: number) => {
  try {
    const raw = localStorage.getItem(PHONE_GUARD_STORAGE_KEY);
    const map: Record<string, { c: number; u: number }> = raw ? JSON.parse(raw) : {};
    for (const v of variants) {
      if (!v) continue;
      if (attempts <= 0 && lockedUntil <= 0) {
        delete map[v];
      } else {
        map[v] = { c: attempts, u: lockedUntil };
      }
    }
    localStorage.setItem(PHONE_GUARD_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage limits
  }
};

const checkPhoneAccessGuard = async (
  variants: string[],
  docsData: any[] = []
): Promise<{ blocked: boolean; attempts: number }> => {
  const now = Date.now();
  const localGuard = readLocalPhoneGuard(variants);
  let attempts = localGuard.attempts;
  let blocked = localGuard.lockedUntil > now;

  for (const d of docsData) {
    if (!d) continue;
    const docUntil = Number(d._s_u || 0);
    const docCount = Number(d._s_c || 0);
    if (docUntil > now) {
      blocked = true;
    }
    if (docUntil === 0 || docUntil > now) {
      if (docCount > attempts) attempts = docCount;
    }
  }

  try {
    const res = await authFetch('/api/auth/phone-guard/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variants }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok === false) {
        blocked = true;
      }
    }
  } catch {
    // fallback to local + Firestore checks
  }

  return { blocked, attempts };
};

const recordPhoneAccessFailure = async (
  variants: string[],
  targetUid?: string | null,
  syncFirestoreDocs: boolean = false
) => {
  const now = Date.now();
  const localGuard = readLocalPhoneGuard(variants);
  const nextAttempts = localGuard.attempts + 1;
  const nextLockedUntil =
    localGuard.lockedUntil > now
      ? localGuard.lockedUntil
      : nextAttempts >= PHONE_GUARD_MAX_ATTEMPTS
      ? now + PHONE_GUARD_BLOCK_MS
      : 0;

  writeLocalPhoneGuard(variants, nextAttempts, nextLockedUntil);

  try {
    const res = await authFetch('/api/auth/phone-guard/fail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variants }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok === false && nextLockedUntil <= now) {
        writeLocalPhoneGuard(variants, PHONE_GUARD_MAX_ATTEMPTS, now + PHONE_GUARD_BLOCK_MS);
      }
    }
  } catch {
    // non-blocking
  }

  if (syncFirestoreDocs) {
    const guardPatch = { _s_c: nextAttempts, _s_u: nextLockedUntil };
    if (targetUid) {
      setDoc(doc(db, 'users', targetUid), guardPatch, { merge: true }).catch(() => {});
    }
    for (const v of variants) {
      if (v) {
        setDoc(doc(db, 'phone_accounts', v), guardPatch, { merge: true }).catch(() => {});
      }
    }
  }
};

const clearPhoneAccessGuard = async (variants: string[], targetUid?: string | null) => {
  writeLocalPhoneGuard(variants, 0, 0);
  const clearPatch = { _s_c: 0, _s_u: 0 };
  if (targetUid) {
    setDoc(doc(db, 'users', targetUid), clearPatch, { merge: true }).catch(() => {});
  }
  for (const v of variants) {
    if (v) {
      setDoc(doc(db, 'phone_accounts', v), clearPatch, { merge: true }).catch(() => {});
    }
  }
};

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'signin',
  targetTabLabel,
  mandatory = false,
  onPhoneAuthSuccess,
  onAuthSuccessNavigate,
}) => {
  // ONLY TWO AUTH CHANNELS: 'phone' (Numéro de Téléphone) or 'google' (Google)
  const [authChannel, setAuthChannel] = useState<'phone' | 'google'>('phone');
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset_secret'>(initialMode);

  // Phone + Password state
  const [selectedCountryCode, setSelectedCountryCode] = useState('+237');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');

  // Secret code reset / modification state
  const [resetOption, setResetOption] = useState<'know_old' | 'forgot'>('forgot');
  const [oldSecretPassword, setOldSecretPassword] = useState('');
  const [newSecretPassword, setNewSecretPassword] = useState('');
  const [confirmNewSecretPassword, setConfirmNewSecretPassword] = useState('');
  const [showOldSecretPassword, setShowOldSecretPassword] = useState(false);
  const [showNewSecretPassword, setShowNewSecretPassword] = useState(false);
  const [securityAccountAnswer, setSecurityAccountAnswer] = useState('');

  // Referral code state
  const [referralCodeInput, setReferralCodeInput] = useState('');

  // Status feedback & first-run Admin setup state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);
  const [adminSetupPassword, setAdminSetupPassword] = useState('');
  const [adminSetupConfirm, setAdminSetupConfirm] = useState('');

  // Synchronize initial mode when modal opens
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setSuccessMsg(null);
      setAdminNeedsSetup(false);
      setAdminSetupPassword('');
      setAdminSetupConfirm('');
      try {
        const savedRef = localStorage.getItem('thiboost_pending_referral');
        if (savedRef) {
          setReferralCodeInput(savedRef.toUpperCase());
        }
      } catch (e) {
        console.warn('Storage read notice:', e);
      }
    } else {
      setError(null);
      setSuccessMsg(null);
      setPassword('');
      setConfirmPassword('');
      setOldSecretPassword('');
      setNewSecretPassword('');
      setConfirmNewSecretPassword('');
      setSecurityAccountAnswer('');
      setAdminNeedsSetup(false);
      setAdminSetupPassword('');
      setAdminSetupConfirm('');
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const initUserDoc = async (
    uid: string,
    userEmail: string | null,
    userName: string | null,
    userPhone?: string | null,
    internalAuthEmail?: string | null
  ): Promise<UserAccount> => {
    const now = new Date().toISOString();
    let account: UserAccount = {
      uid,
      email: userEmail || null,
      phoneNumber: userPhone || undefined,
      displayName: userName || (userEmail ? userEmail.split('@')[0] : 'Membre ThiBoost'),
      role: 'user',
      walletBalanceUSD: 0.0,
      createdAt: now,
      isAnonymous: false,
    };

    try {
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      const resolvedRole = await resolveEffectiveUserRole({
        uid,
        email: userEmail,
        phoneNumber: userPhone,
        role: snap.exists() ? snap.data()?.role : undefined,
      });

      if (!snap.exists()) {
        const generatedRefCode = `TB-${uid.slice(0, 6).toUpperCase()}`;
        const refBy = (referralCodeInput || localStorage.getItem('thiboost_pending_referral') || '').trim().toUpperCase();

        const newDocData = {
          email: userEmail || '',
          internalAuthEmail: internalAuthEmail || (userEmail?.endsWith('@thiboost.user') ? userEmail : null),
          phoneNumber: userPhone || '',
          displayName: userName || (userPhone ? `Membre ${userPhone}` : (userEmail ? userEmail.split('@')[0] : 'Membre ThiBoost')),
          role: resolvedRole,
          walletBalanceUSD: 0.0, // Strictly 0 solde for all new users and guests
          referralCode: generatedRefCode,
          referredBy: refBy || null,
          referralEarningsUSD: 0.0,
          referralsCount: 0,
          referralHistory: [],
          isPhoneAuth: Boolean(userPhone),
          accountType: 'google_auth',
          createdAt: now,
        };

        await setDoc(userRef, newDocData, { merge: true });

        account = {
          ...account,
          ...newDocData,
          email: userEmail || null,
          phoneNumber: userPhone || undefined,
        };
      } else {
        const data = snap.data();
        const patch: Record<string, any> = {
          lastLoginAt: now,
        };
        if (userPhone && !data.phoneNumber) {
          patch.phoneNumber = userPhone;
        }
        if (userEmail && !data.email) {
          patch.email = userEmail;
        }
        if (userName && !data.displayName) {
          patch.displayName = userName;
        }
        if (resolvedRole !== data.role) {
          patch.role = resolvedRole;
        }
        if (Object.keys(patch).length > 0) {
          await setDoc(userRef, patch, { merge: true }).catch(() => {});
        }

        account = {
          uid,
          email: userEmail || data.email || null,
          phoneNumber: data.phoneNumber || userPhone || undefined,
          displayName: data.displayName || userName || (userEmail ? userEmail.split('@')[0] : 'Membre ThiBoost'),
          role: resolvedRole,
          walletBalanceUSD: Number(data.walletBalanceUSD || 0),
          createdAt: data.createdAt || now,
          referralCode: data.referralCode,
          referredBy: data.referredBy,
          referralEarningsUSD: data.referralEarningsUSD,
          referralsCount: data.referralsCount,
          totalSpentUSD: data.totalSpentUSD,
          loyaltyPoints: data.loyaltyPoints,
          loyaltyTier: data.loyaltyTier,
          isVIP: Boolean(data.isVIP),
          hasClaimedFbTrial: Boolean(data.hasClaimedFbTrial),
        };
      }
    } catch (err) {
      console.warn('Could not sync user profile in Firestore:', err);
    }

    return account;
  };

  // First-run Super Admin configuration handler
  const handleInitialAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!adminSetupPassword || adminSetupPassword.length < 6) {
      setError('Le code d’accès administrateur doit comporter au moins 6 caractères.');
      return;
    }
    if (adminSetupPassword !== adminSetupConfirm) {
      setError('Les deux codes saisis ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      const res = await authFetch('/api/auth/admin-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: phoneNumber.trim() || 'paulgoliath79@gmail.com',
          password: adminSetupPassword,
          confirmPassword: adminSetupConfirm,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.account) {
        throw new Error(data?.error || 'Impossible de configurer l’accès administrateur.');
      }

      if (data.token) {
        setInMemorySessionToken(data.token);
      }

      const masterAccount = data.account as UserAccount;
      try {
        const safeProfile = {
          uid: masterAccount.uid,
          email: masterAccount.email,
          phoneNumber: masterAccount.phoneNumber,
          displayName: masterAccount.displayName,
          role: 'admin',
          isVIP: true,
          vipGrantedByAdmin: true,
          lastLoginAt: new Date().toISOString(),
        };
        setDoc(doc(db, 'users', masterAccount.uid), safeProfile, { merge: true }).catch(() => {});
        localStorage.setItem('thiboost_phone_user_session', JSON.stringify(masterAccount));
        window.dispatchEvent(new CustomEvent('thiboost_phone_login', { detail: masterAccount }));
        persistActiveSessionAcrossDevices(masterAccount);
      } catch {}

      if (onPhoneAuthSuccess) onPhoneAuthSuccess(masterAccount);
      if (onAuthSuccessNavigate) onAuthSuccessNavigate();

      setAdminNeedsSetup(false);
      setSuccessMsg('Code d’accès Administrateur Principal configuré et connexion réussie.');
      setTimeout(() => onClose(), 500);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la configuration initiale.');
    } finally {
      setLoading(false);
    }
  };

  // Helper: checks Firestore collections across all phone variants to reject duplicates
  const findExistingPhoneInFirestore = async (variants: string[], plusVariants: string[]) => {
    for (const variant of variants) {
      try {
        const regSnap = await getDoc(doc(db, 'phone_registry', variant));
        if (regSnap.exists()) return regSnap.data() || { registered: true };
      } catch {}
      try {
        const pSnap = await getDoc(doc(db, 'phone_accounts', variant));
        if (pSnap.exists()) {
          const d = pSnap.data();
          if (d?.uid || d?.phoneNumber || d?.phoneClean || d?.password) return d;
        }
      } catch {}
      try {
        const uSnap = await getDoc(doc(db, 'users', `phone_${variant}`));
        if (uSnap.exists()) {
          const d = uSnap.data();
          if (d?.uid || d?.phoneNumber || d?.phoneClean || d?.password) return d;
        }
      } catch {}
    }
    if (variants.length > 0 && variants.length <= 10) {
      try {
        const qClean = query(collection(db, 'users'), where('phoneClean', 'in', variants));
        const sClean = await getDocs(qClean);
        if (!sClean.empty) return sClean.docs[0].data();
      } catch {}
    }
    if (plusVariants.length > 0 && plusVariants.length <= 10) {
      try {
        const qPlus = query(collection(db, 'users'), where('phoneNumber', 'in', plusVariants));
        const sPlus = await getDocs(qPlus);
        if (!sPlus.empty) return sPlus.docs[0].data();
      } catch {}
    }
    return null;
  };

  // 1. SERVER-VERIFIED PHONE NUMBER / EMAIL REGISTRATION & LOGIN
  const handlePhonePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const rawInput = phoneNumber.trim();
      const isEmailInput = rawInput.includes('@');
      const rawClean = rawInput.replace(/\D/g, '');

      if (!isEmailInput && rawClean.length < 6) {
        throw new Error('Veuillez renseigner un numéro de téléphone mobile valide ou votre adresse email.');
      }
      if (isEmailInput && !rawInput.includes('.')) {
        throw new Error('Veuillez renseigner une adresse email valide.');
      }

      if (!password.trim() || password.length < 6) {
        throw new Error('Le mot de passe / code secret doit comporter au moins 6 caractères.');
      }

      const { fullInternational, cleanDigits } = !isEmailInput
        ? normalizePhoneAuth(phoneNumber, selectedCountryCode)
        : { fullInternational: '', cleanDigits: '' };
      const phoneVariants = !isEmailInput ? getPhoneVariants(fullInternational) : { allDigitVariants: [], core9: '' };
      const allCheckVariants = Array.from(
        new Set([cleanDigits, ...phoneVariants.allDigitVariants, phoneVariants.core9].filter(Boolean))
      );
      const allPlusVariants = Array.from(
        new Set([fullInternational, ...allCheckVariants.map((v) => `+${v}`)].filter(Boolean))
      );

      // 👑 SUPER ADMIN ACCESS (Verified strictly on server with hashed passcode, never hardcoded)
      const isSuperAdminEmail = isEmailInput && rawInput.toLowerCase() === 'paulgoliath79@gmail.com';
      const isSuperAdminPhone =
        !isEmailInput && (cleanDigits.includes('690376452') || rawClean.includes('690376452'));

      if (isSuperAdminEmail || isSuperAdminPhone) {
        if (mode === 'signup' && isSuperAdminPhone) {
          setMode('signin');
          throw new Error('Ce numéro de téléphone est déjà réservé à un compte existant. Veuillez vous connecter.');
        }

        const loginRes = await authFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: rawInput,
            password,
            countryCode: selectedCountryCode,
          }),
        });
        const loginData = await loginRes.json().catch(() => ({}));

        if (loginRes.status === 403 && loginData?.needsAdminSetup) {
          setAdminNeedsSetup(true);
          setAdminSetupPassword('');
          setAdminSetupConfirm('');
          throw new Error(
            loginData?.error || 'Première connexion : définissez votre code d’accès Administrateur Principal.'
          );
        }

        if (!loginRes.ok || !loginData?.success || !loginData?.account) {
          throw new Error(loginData?.error || 'Identifiant ou mot de passe incorrect.');
        }

        if (loginData.token) {
          setInMemorySessionToken(loginData.token);
        }

        const masterAccount = loginData.account as UserAccount;
        const now = new Date().toISOString();
        try {
          const safeDocPayload = {
            uid: masterAccount.uid,
            email: masterAccount.email,
            phoneNumber: masterAccount.phoneNumber,
            displayName: masterAccount.displayName,
            role: 'admin',
            isVIP: true,
            vipGrantedByAdmin: true,
            phoneClean: '237690376452',
            countryCode: '+237',
            accountType: 'master_admin',
            lastLoginAt: now,
          };
          setDoc(doc(db, 'users', masterAccount.uid), safeDocPayload, { merge: true }).catch(() => {});
          localStorage.setItem('thiboost_phone_user_session', JSON.stringify(masterAccount));
          window.dispatchEvent(new CustomEvent('thiboost_phone_login', { detail: masterAccount }));
          persistActiveSessionAcrossDevices(masterAccount);
        } catch {}

        if (onPhoneAuthSuccess) onPhoneAuthSuccess(masterAccount);
        if (onAuthSuccessNavigate) onAuthSuccessNavigate();

        setSuccessMsg('Connexion Super Administrateur réussie 👑 ! Bienvenue Paul Goliath.');
        setTimeout(() => onClose(), 500);
        return;
      }

      // Standard Email sign-in (verified on server)
      if (isEmailInput) {
        const cleanEmail = rawInput.toLowerCase();
        const emailLoginRes = await authFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: cleanEmail, password }),
        });
        const emailLoginData = await emailLoginRes.json().catch(() => ({}));
        if (!emailLoginRes.ok || !emailLoginData?.success || !emailLoginData?.account) {
          if (emailLoginRes.status === 404 || emailLoginData?.notFound) {
            setMode('signup');
          }
          throw new Error(emailLoginData?.error || 'Mot de passe ou code secret incorrect pour cette adresse e-mail.');
        }

        if (emailLoginData.token) {
          setInMemorySessionToken(emailLoginData.token);
        }
        const verifiedEmailAccount = emailLoginData.account as UserAccount;

        try {
          localStorage.setItem('thiboost_phone_user_session', JSON.stringify(verifiedEmailAccount));
          window.dispatchEvent(new CustomEvent('thiboost_phone_login', { detail: verifiedEmailAccount }));
          persistActiveSessionAcrossDevices(verifiedEmailAccount);
        } catch {}

        if (onPhoneAuthSuccess) onPhoneAuthSuccess(verifiedEmailAccount);
        if (onAuthSuccessNavigate) onAuthSuccessNavigate();

        setSuccessMsg(`Connexion réussie ! Bienvenue ${verifiedEmailAccount.displayName}.`);
        setTimeout(() => onClose(), 500);
        return;
      }

      const phoneDocRef = doc(db, 'phone_accounts', cleanDigits);
      const guardVariants = allCheckVariants;
      const preGuardCheck = await checkPhoneAccessGuard(guardVariants);
      if (preGuardCheck.blocked) {
        throw new Error('Numéro de téléphone ou mot de passe incorrect.');
      }

      if (mode === 'signup') {
        if (password !== confirmPassword) {
          throw new Error('Les deux mots de passe ne correspondent pas.');
        }

        // 1. Check Firestore across phone_registry, phone_accounts & users (rejects ANY match even without password field)
        const existingPhoneData = await findExistingPhoneInFirestore(allCheckVariants, allPlusVariants);
        const postGuardCheck = await checkPhoneAccessGuard(
          guardVariants,
          existingPhoneData ? [existingPhoneData] : []
        );
        if (postGuardCheck.blocked) {
          throw new Error('Numéro de téléphone ou mot de passe incorrect.');
        }
        if (existingPhoneData) {
          setMode('signin');
          throw new Error(
            'Ce numéro de téléphone est déjà utilisé par un compte existant. Veuillez vous connecter.'
          );
        }

        // 2. Atomic Server Registration (withPhoneLock + phone_registry.json + Firestore REST check -> 409 on conflict)
        const refBy = (referralCodeInput || localStorage.getItem('thiboost_pending_referral') || '').trim().toUpperCase();
        const registerRes = await authFetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phoneNumber,
            countryCode: selectedCountryCode,
            password,
            confirmPassword,
            displayName: displayName.trim(),
            referralCode: refBy || undefined,
          }),
        });
        const registerData = await registerRes.json().catch(() => ({}));

        if (registerRes.status === 409 || registerData?.duplicatePhone) {
          setMode('signin');
          throw new Error(
            registerData?.error || 'Ce numéro de téléphone est déjà utilisé par un compte existant. Veuillez vous connecter.'
          );
        }
        if (!registerRes.ok || !registerData?.success || !registerData?.account) {
          throw new Error(registerData?.error || 'Erreur lors de la création du compte.');
        }

        if (registerData.token) {
          setInMemorySessionToken(registerData.token);
        }

        const serverAccount = registerData.account as UserAccount;
        const uid = serverAccount.uid || `phone_${cleanDigits}`;
        const now = new Date().toISOString();

        // Check resolved effective role (e.g. pre-appointed sub_admin)
        const resolvedRole = await resolveEffectiveUserRole({
          uid,
          email: serverAccount.email || null,
          phoneNumber: fullInternational,
          role: serverAccount.role,
        });

        const personalAccountData: UserAccount = {
          ...serverAccount,
          uid,
          phoneNumber: serverAccount.phoneNumber || fullInternational,
          displayName: serverAccount.displayName || displayName.trim() || `Membre ${fullInternational}`,
          role: resolvedRole,
          walletBalanceUSD: Number(serverAccount.walletBalanceUSD || 0.0),
          createdAt: serverAccount.createdAt || now,
        };

        // Never store plaintext password in Firestore!
        const safeDocPayload = {
          ...personalAccountData,
          phoneClean: cleanDigits,
          countryCode: selectedCountryCode,
          accountType: 'phone_database',
          storageType: 'firestore_donnees',
          lastLoginAt: now,
        };

        // 3. Persist non-sensitive profile + write-once phone_registry lock across variants in Firestore
        await setDoc(doc(db, 'users', uid), safeDocPayload, { merge: true }).catch(() => {});
        await setDoc(phoneDocRef, safeDocPayload, { merge: true }).catch(() => {});
        for (const variant of allCheckVariants) {
          setDoc(doc(db, 'phone_registry', variant), {
            registered: true,
            uidRef: uid,
            createdAt: now,
          }).catch(() => {});
        }

        try {
          localStorage.setItem('thiboost_phone_user_session', JSON.stringify(personalAccountData));
          window.dispatchEvent(new CustomEvent('thiboost_phone_login', { detail: personalAccountData }));
          persistActiveSessionAcrossDevices(personalAccountData);
        } catch {}

        if (onPhoneAuthSuccess) onPhoneAuthSuccess(personalAccountData);
        if (onAuthSuccessNavigate) onAuthSuccessNavigate();

        setSuccessMsg(
          `Compte créé avec succès pour le ${personalAccountData.phoneNumber} ! Synchronisation active avec vos appareils.`
        );
        setTimeout(() => {
          onClose();
          window.dispatchEvent(new CustomEvent('thiboost_account_registered', { detail: personalAccountData }));
        }, 600);
      } else {
        // Mode 'signin': Server-Verified Login (handles scrypt hashing, legacy migration & lockouts)
        const loginRes = await authFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: rawInput,
            password,
            countryCode: selectedCountryCode,
          }),
        });
        const loginData = await loginRes.json().catch(() => ({}));

        if (loginRes.status === 404 || loginData?.notFound) {
          setMode('signup');
          setConfirmPassword(password);
          throw new Error(
            loginData?.error ||
              'Nouveau numéro détecté. Veuillez confirmer vos informations pour finaliser votre inscription.'
          );
        }

        if (loginRes.status === 401 || loginRes.status === 429) {
          await recordPhoneAccessFailure(guardVariants, `phone_${cleanDigits}`, false);
          throw new Error(loginData?.error || 'Numéro de téléphone ou mot de passe incorrect.');
        }

        if (!loginRes.ok || !loginData?.success || !loginData?.account) {
          throw new Error(loginData?.error || 'Une erreur est survenue lors de la connexion.');
        }

        if (loginData.token) {
          setInMemorySessionToken(loginData.token);
        }

        const verifiedAccount = loginData.account as UserAccount;
        const activeUid = verifiedAccount.uid || `phone_${cleanDigits}`;
        await clearPhoneAccessGuard(guardVariants, activeUid);

        const preResolvedRole = await resolveEffectiveUserRole({
          uid: activeUid,
          email: verifiedAccount.email || null,
          phoneNumber: verifiedAccount.phoneNumber || fullInternational,
          role: verifiedAccount.role,
        });

        const finalAccount: UserAccount = {
          ...verifiedAccount,
          uid: activeUid,
          role: preResolvedRole,
        };

        // Sync non-sensitive profile fields cleanly (NO plaintext password field!)
        const now = new Date().toISOString();
        setDoc(
          doc(db, 'users', activeUid),
          {
            uid: finalAccount.uid,
            email: finalAccount.email || null,
            phoneNumber: finalAccount.phoneNumber || fullInternational,
            displayName: finalAccount.displayName,
            role: finalAccount.role,
            phoneClean: cleanDigits,
            lastLoginAt: now,
          },
          { merge: true }
        ).catch(() => {});

        try {
          localStorage.setItem('thiboost_phone_user_session', JSON.stringify(finalAccount));
          window.dispatchEvent(new CustomEvent('thiboost_phone_login', { detail: finalAccount }));
          persistActiveSessionAcrossDevices(finalAccount);
        } catch {}

        if (onPhoneAuthSuccess) onPhoneAuthSuccess(finalAccount);
        if (onAuthSuccessNavigate) onAuthSuccessNavigate();

        setSuccessMsg('Connexion réussie ! Bienvenue sur ThiBoost.');
        setTimeout(() => onClose(), 600);
      }
    } catch (err: any) {
      let message = 'Une erreur est survenue lors de l’authentification.';
      if (err.code === 'auth/email-already-in-use') {
        message = 'Ce numéro de téléphone possède déjà un compte. Cliquez sur "Se Connecter" pour entrer votre mot de passe.';
      } else if (
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/user-not-found' ||
        err.code === 'auth/too-many-requests'
      ) {
        message = 'Numéro de téléphone ou mot de passe incorrect.';
      } else if (err.code === 'auth/weak-password') {
        message = 'Le mot de passe doit comporter au moins 6 caractères.';
      } else if (err.message) {
        message = err.message;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // 2. SERVER-VERIFIED SECRET CODE RESET
  const handleResetSecretCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const rawInput = phoneNumber.trim();
      if (!rawInput) {
        throw new Error('Veuillez renseigner votre numéro de téléphone mobile ou adresse e-mail.');
      }
      if (!newSecretPassword || newSecretPassword.length < 6) {
        throw new Error('Le nouveau code secret doit comporter au moins 6 caractères ou chiffres.');
      }
      if (newSecretPassword !== confirmNewSecretPassword) {
        throw new Error('La confirmation du nouveau code secret ne correspond pas.');
      }
      if (resetOption === 'forgot' && securityAccountAnswer.trim().length < 3) {
        throw new Error(
          'Veuillez saisir votre nom complet, adresse e-mail ou code de parrainage enregistré pour vérifier votre identité.'
        );
      }

      const res = await authFetch('/api/auth/reset-secret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: rawInput,
          resetOption,
          oldPassword: oldSecretPassword,
          newPassword: newSecretPassword,
          confirmNewPassword: confirmNewSecretPassword,
          securityAnswer: securityAccountAnswer.trim(),
          countryCode: selectedCountryCode,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Impossible de modifier le code secret. Vérifiez vos informations.');
      }

      if (!rawInput.includes('@')) {
        const { fullInternational, cleanDigits } = normalizePhoneAuth(rawInput, selectedCountryCode);
        const variants = getPhoneVariants(fullInternational);
        writeLocalPhoneGuard(
          Array.from(new Set([cleanDigits, ...variants.allDigitVariants].filter(Boolean))),
          0,
          0
        );
      }

      setSuccessMsg(
        data?.message ||
          'Votre code secret a été modifié avec succès ! Vous pouvez désormais vous connecter avec votre nouveau code.'
      );
      setPassword(newSecretPassword);
      setMode('signin');
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la modification du code secret.');
    } finally {
      setLoading(false);
    }
  };

  // 3. GOOGLE AUTHENTICATION
  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const exchanged = await exchangeFirebaseUserForServerSession(cred.user);

      // Duplicate phone protection when linking Google phoneNumber
      if (cred.user.phoneNumber) {
        const variants = getPhoneVariants(cred.user.phoneNumber);
        const existingPhoneDoc = await findExistingPhoneInFirestore(
          variants.allDigitVariants,
          [cred.user.phoneNumber, ...variants.allDigitVariants.map((v) => `+${v}`)]
        );
        if (existingPhoneDoc && existingPhoneDoc.uid && existingPhoneDoc.uid !== cred.user.uid) {
          throw new Error('Ce numéro de téléphone est déjà associé à un autre compte existant.');
        }
      }

      const userAccount =
        exchanged.account ||
        (await initUserDoc(cred.user.uid, cred.user.email, cred.user.displayName, cred.user.phoneNumber));

      // Save user session locally for instant recognition
      try {
        localStorage.setItem('thiboost_phone_user_session', JSON.stringify(userAccount));
        window.dispatchEvent(new CustomEvent('thiboost_phone_login', { detail: userAccount }));
        persistActiveSessionAcrossDevices(userAccount);
      } catch {}

      if (onPhoneAuthSuccess) {
        onPhoneAuthSuccess(userAccount);
      }
      if (onAuthSuccessNavigate) {
        onAuthSuccessNavigate();
      }

      setSuccessMsg(
        mode === 'signup'
          ? 'Compte créé avec succès avec Google ! Bienvenue sur ThiBoost.'
          : 'Connexion avec Google réussie ! Bienvenue sur ThiBoost.'
      );

      setTimeout(() => {
        onClose();
        if (mode === 'signup') {
          window.dispatchEvent(new CustomEvent('thiboost_account_registered', { detail: userAccount }));
        }
      }, 600);
    } catch (err: any) {
      const errCode = err?.code || '';
      const errMessage = String(err?.message || '');
      if (
        errCode === 'auth/popup-closed-by-user' ||
        errCode === 'auth/cancelled-popup-request' ||
        errMessage.includes('auth/popup-closed-by-user') ||
        errMessage.includes('auth/cancelled-popup-request')
      ) {
        setError('La fenêtre Google a été fermée. Vous pouvez réessayer ou vous inscrire avec votre Numéro Mobile.');
        return;
      }
      if (errCode === 'auth/popup-blocked' || errMessage.includes('auth/popup-blocked')) {
        setError('Votre navigateur a bloqué la fenêtre Google. Autorisez les pop-ups pour continuer avec Google ou utilisez l’onglet Numéro Mobile.');
        return;
      }
      if (errCode === 'auth/unauthorized-domain' || errMessage.includes('auth/unauthorized-domain')) {
        setAuthChannel('phone');
        setError('L’authentification par Numéro Mobile a été sélectionnée pour une connexion instantanée sur ce domaine.');
        return;
      }
      setError(err?.message || 'Échec de l’authentification Google. Vous pouvez utiliser votre Numéro Mobile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      id="auth-modal-overlay"
      className="fixed inset-0 z-[70] overflow-y-auto flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        id="auth-modal-card"
        className="relative w-full max-w-md my-auto max-h-[92dvh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200"
      >
        {/* Top Header Graphic */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 p-6 text-white text-center relative border-b border-amber-500/20">
          {!mandatory && (
            <button
              id="auth-modal-close-btn"
              onClick={onClose}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          <div className="flex justify-center mb-3">
            <BrandLogo size="lg" showText={false} />
          </div>
          <h2 className="text-xl font-black tracking-tight text-white">
            {mode === 'signup'
              ? 'Inscription & Création de Compte'
              : mode === 'reset_secret'
              ? 'Modifier mon Code Secret'
              : 'Connexion Espace Client'}
          </h2>
          <p className="text-xs text-amber-200/90 mt-1">
            {mode === 'signup'
              ? 'Inscrivez-vous en 10 secondes avec votre numéro mobile ou votre compte Google'
              : mode === 'reset_secret'
              ? 'Définissez un nouveau code secret ou mot de passe pour vos appareils'
              : 'Accédez à votre portefeuille et vos commandes en toute sécurité'}
          </p>
        </div>

        {/* Mode Selector Tabs (Se Connecter / S'inscrire) */}
        {mode !== 'reset_secret' ? (
          <div className="flex border-b border-slate-200 bg-slate-50/70 p-1 gap-1">
            <button
              id="auth-tab-signin"
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-indigo-900 shadow-xs border border-slate-200/80 font-black'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Se Connecter
            </button>
            <button
              id="auth-tab-signup"
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-indigo-600 text-white shadow-xs border border-indigo-600 font-black'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              S'inscrire
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50/90 px-4 py-2.5">
            <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
              <Key className="w-3.5 h-3.5 text-amber-600" />
              Modifier mon mot de passe
            </span>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
            >
              ← Se Connecter
            </button>
          </div>
        )}

        {/* Authentication Channel Selector: Numéro de Téléphone OU Google */}
        <div className="grid grid-cols-2 p-2.5 gap-2 bg-slate-100/80 border-b border-slate-200">
          <button
            id="auth-channel-phone-btn"
            type="button"
            onClick={() => {
              setAuthChannel('phone');
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
              authChannel === 'phone'
                ? 'bg-white text-indigo-900 shadow-xs border border-slate-300 ring-2 ring-indigo-500/20'
                : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="truncate">Numéro Mobile</span>
          </button>

          <button
            id="auth-channel-google-btn"
            type="button"
            onClick={() => {
              setAuthChannel('google');
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
              authChannel === 'google'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-300 ring-2 ring-indigo-500/20'
                : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
              />
            </svg>
            <span className="truncate">Google</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2.5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* MODE: MODIFIER / RÉINITIALISER LE CODE SECRET */}
          {mode === 'reset_secret' && (
            <form onSubmit={handleResetSecretCode} className="space-y-3.5 animate-in fade-in duration-200">
              <div className="p-3.5 bg-amber-50/90 border border-amber-300 rounded-2xl space-y-1">
                <div className="flex items-center gap-2 text-xs font-black text-amber-950">
                  <Key className="w-4 h-4 text-amber-600" />
                  <span>Modification du Code Secret / Mot de Passe</span>
                </div>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Définissez un nouveau code secret (au moins 6 caractères ou chiffres) pour sécuriser votre compte et vous connecter sur n'importe quel appareil.
                </p>
              </div>

              {/* Contact identifier (Phone or Email) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Numéro de Téléphone Mobile ou Email du compte :
                </label>
                <div className="flex gap-2">
                  {!phoneNumber.includes('@') && (
                    <div className="relative w-36 shrink-0">
                      <select
                        value={selectedCountryCode}
                        onChange={(e) => setSelectedCountryCode(e.target.value)}
                        className="w-full appearance-none pl-2.5 pr-7 py-2.5 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900 cursor-pointer"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.code}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  )}
                  <div className="relative flex-1">
                    {phoneNumber.includes('@') ? (
                      <Mail className="w-4 h-4 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    ) : (
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    )}
                    <input
                      type={phoneNumber.includes('@') ? 'email' : 'text'}
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="Numéro de téléphone ou email"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Verification mode toggle */}
              <div className="space-y-1.5 pt-0.5">
                <label className="block text-xs font-bold text-slate-700">
                  Option de modification :
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setResetOption('forgot')}
                    className={`py-2 px-2.5 text-xs font-bold rounded-xl border text-center transition cursor-pointer ${
                      resetOption === 'forgot'
                        ? 'bg-amber-100 border-amber-400 text-amber-950 font-black shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    J'ai oublié mon code
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetOption('know_old')}
                    className={`py-2 px-2.5 text-xs font-bold rounded-xl border text-center transition cursor-pointer ${
                      resetOption === 'know_old'
                        ? 'bg-amber-100 border-amber-400 text-amber-950 font-black shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Je connais l'ancien code
                  </button>
                </div>
              </div>

              {resetOption === 'know_old' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ancien Code Secret / Mot de Passe :
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showOldSecretPassword ? 'text' : 'password'}
                      required
                      value={oldSecretPassword}
                      onChange={(e) => setOldSecretPassword(e.target.value)}
                      placeholder="Saisissez l'ancien code secret"
                      className="w-full pl-9 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-medium text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldSecretPassword(!showOldSecretPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                    >
                      {showOldSecretPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nom complet, e-mail ou code parrainage du compte (Requis) :
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={securityAccountAnswer}
                      onChange={(e) => setSecurityAccountAnswer(e.target.value)}
                      placeholder="Nom, e-mail ou code parrainage (ex: TB-XXXXX)"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-medium text-slate-900"
                    />
                  </div>
                </div>
              )}

              {/* New Secret Code */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nouveau Code Secret (au moins 6 caractères ou chiffres) :
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showNewSecretPassword ? 'text' : 'password'}
                    required
                    value={newSecretPassword}
                    onChange={(e) => setNewSecretPassword(e.target.value)}
                    placeholder="Nouveau mot de passe (min 6 car.)"
                    className="w-full pl-9 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-medium text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewSecretPassword(!showNewSecretPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                  >
                    {showNewSecretPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm New Secret Code */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Confirmer le Nouveau Code Secret :
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showNewSecretPassword ? 'text' : 'password'}
                    required
                    value={confirmNewSecretPassword}
                    onChange={(e) => setConfirmNewSecretPassword(e.target.value)}
                    placeholder="Répétez le nouveau code"
                    className="w-full pl-9 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-medium text-slate-900"
                  />
                </div>
              </div>

              {/* Submit button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 text-sm font-black rounded-xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 active:scale-[0.98] mt-2"
              >
                {loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Valider mon Nouveau Code Secret</span>
                  </>
                )}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-indigo-600 hover:underline cursor-pointer"
                >
                  ← Revenir à la Connexion
                </button>
              </div>
            </form>
          )}

          {/* FIRST-RUN SUPER ADMIN SETUP FORM */}
          {adminNeedsSetup && mode !== 'reset_secret' && (
            <form onSubmit={handleInitialAdminClaim} className="space-y-3.5 p-4 bg-amber-50 border border-amber-300 rounded-2xl animate-in fade-in duration-200">
              <div className="flex items-center gap-2 text-xs font-black text-amber-950">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>Configuration Initiale Administrateur Principal</span>
              </div>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                Définissez maintenant votre mot de passe Administrateur Principal (min. 6 caractères). Il sera chiffré sur le serveur.
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nouveau mot de passe Administrateur
                </label>
                <input
                  type="password"
                  required
                  value={adminSetupPassword}
                  onChange={(e) => setAdminSetupPassword(e.target.value)}
                  placeholder="Min. 6 caractères"
                  className="w-full px-3 py-2.5 text-sm bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Confirmer le mot de passe Administrateur
                </label>
                <input
                  type="password"
                  required
                  value={adminSetupConfirm}
                  onChange={(e) => setAdminSetupConfirm(e.target.value)}
                  placeholder="Répétez votre mot de passe"
                  className="w-full px-3 py-2.5 text-sm bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-slate-900"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAdminNeedsSetup(false)}
                  className="px-3 py-2.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Enregistrer et Me Connecter
                </button>
              </div>
            </form>
          )}

          {/* CHANNEL 1: SIMPLE PHONE NUMBER OR EMAIL + PASSWORD (MODE SIGNIN / SIGNUP) */}
          {!adminNeedsSetup && mode !== 'reset_secret' && authChannel === 'phone' && (
            <form onSubmit={handlePhonePasswordAuth} className="space-y-3.5 animate-in fade-in duration-200">
              {/* Contact (Phone or Email) Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Numéro de Téléphone Mobile ou Email
                </label>
                <div className="flex gap-2">
                  {!phoneNumber.includes('@') && (
                    <div className="relative w-36 shrink-0 animate-in fade-in">
                      <select
                        id="auth-phone-country-select"
                        value={selectedCountryCode}
                        onChange={(e) => setSelectedCountryCode(e.target.value)}
                        className="w-full appearance-none pl-2.5 pr-7 py-2.5 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-900 cursor-pointer"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.code}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  )}

                  <div className="relative flex-1">
                    {phoneNumber.includes('@') ? (
                      <Mail className="w-4 h-4 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    ) : (
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    )}
                    <input
                      id="auth-phone-number-input"
                      type={phoneNumber.includes('@') ? 'email' : 'text'}
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="Numéro de téléphone ou email"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mot de Passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-phone-password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Au moins 6 caractères' : 'Votre mot de passe'}
                    className="w-full pl-9 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Secret code modification shortcut */}
                {mode === 'signin' && (
                  <div className="flex items-center justify-between pt-1.5">
                    <span className="text-[11px] text-slate-400 font-medium">Accès sécurisé</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset_secret');
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Key className="w-3.5 h-3.5 text-amber-500" />
                      <span>Modifier mon code secret ?</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Extra fields only for signup */}
              {mode === 'signup' && (
                <>
                  {/* Confirm Password */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Confirmer le Mot de Passe
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-phone-confirm-password-input"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Répétez votre mot de passe"
                        className="w-full pl-9 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Name or Pseudo (Optional) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nom ou Pseudo (Optionnel)
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-phone-displayname-input"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Votre nom ou pseudo"
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium text-slate-900"
                      />
                    </div>
                  </div>

                  {/* Referral Code (Optional) */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-700">
                        Code Parrainage (Optionnel)
                      </label>
                      <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded">
                        +10% Bonus
                      </span>
                    </div>
                    <div className="relative">
                      <Gift className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-phone-referral-input"
                        type="text"
                        value={referralCodeInput}
                        onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
                        placeholder="Code de parrainage (facultatif)"
                        className="w-full pl-9 pr-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-mono font-bold text-slate-900 uppercase"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Action Button */}
              <button
                id="auth-phone-submit-btn"
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-sm font-black rounded-xl shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 active:scale-[0.98] mt-2"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : mode === 'signup' ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>Créer mon Compte Immédiatement</span>
                  </>
                ) : (
                  <>
                    <span>Se Connecter</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="relative flex items-center justify-center my-3">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-2.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
                  ou
                </span>
                <div className="border-t border-slate-200 w-full" />
              </div>

              <button
                id="auth-phone-quick-google-btn"
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-3 px-4 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-bold rounded-xl border border-slate-300 shadow-xs flex items-center justify-center gap-2.5 transition cursor-pointer active:scale-[0.98] disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                  />
                </svg>
                <span>{mode === 'signup' ? "S'inscrire avec Google" : "Continuer avec Google"}</span>
              </button>
            </form>
          )}

          {/* CHANNEL 2: GOOGLE */}
          {authChannel === 'google' && (
            <div className="space-y-4 text-center py-2 animate-in fade-in duration-200">
              <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2 text-left">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <span>Compte Google 100% Sécurisé</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {mode === 'signup'
                    ? 'Inscrivez-vous directement avec votre compte Google. Votre profil et votre portefeuille sécurisé sont immédiatement créés.'
                    : 'Connectez-vous directement avec votre compte Google. Votre profil et votre portefeuille sécurisé sont immédiatement synchronisés.'}
                </p>
              </div>

              {mode === 'signup' && (
                <div className="text-left">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">
                      Code Parrainage (Optionnel)
                    </label>
                    <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1 py-0.2 rounded">
                      +10% Bonus
                    </span>
                  </div>
                  <div className="relative">
                    <Gift className="w-4 h-4 text-amber-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-google-referral"
                      type="text"
                      value={referralCodeInput}
                      onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
                      placeholder="Code de parrainage (facultatif)"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-mono font-bold text-slate-900 uppercase"
                    />
                  </div>
                </div>
              )}

              <button
                id="auth-google-direct-btn"
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-3.5 px-5 bg-white hover:bg-slate-50 text-slate-800 text-sm font-black rounded-2xl border border-slate-300 shadow-md flex items-center justify-center gap-3 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-slate-400 border-t-indigo-600 rounded-full animate-spin" />
                ) : (
                  <>
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                      />
                    </svg>
                    <span>{mode === 'signup' ? "S'inscrire avec Google" : "Continuer avec Google"}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Quick toggle between Sign in & Sign up */}
          {mode !== 'reset_secret' && (
            <div className="text-center pt-2 border-t border-slate-100">
            {mode === 'signup' ? (
              <p className="text-xs text-slate-500">
                Vous avez déjà un compte ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                  }}
                  className="font-bold text-indigo-600 hover:underline cursor-pointer"
                >
                  Se connecter
                </button>
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Nouveau sur ThiBoost ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className="font-bold text-indigo-600 hover:underline cursor-pointer"
                >
                  Créer un compte en 10 secondes
                </button>
              </p>
            )}

            {/* Quick Cross-Device Pairing Shortcut */}
            <div className="pt-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(
                    new CustomEvent('thiboost_open_device_sync', {
                      detail: { initialTab: 'claim' },
                    })
                  );
                }}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-indigo-50/70 text-indigo-700 dark:text-indigo-400 text-xs font-bold transition flex items-center justify-center gap-2 border border-slate-200 hover:border-indigo-300 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                <span>Déjà inscrit sur un autre appareil ? Synchroniser</span>
              </button>
            </div>
          </div>
        )}
        </div>

        {/* Footer Security Badge */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 text-center">
          <p className="text-[10px] text-slate-500 font-medium flex items-center justify-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Infrastructure 100% sécurisée & certifiée ThiBoost 🇨🇲</span>
          </p>
        </div>
      </div>
    </div>
  );
};
