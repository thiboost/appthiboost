import { UserAccount } from '../types';
import { authFetch } from './authSession';
import {
  db as firestoreDb,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
} from '../firebase';

export interface SubAdminRecord {
  uid: string;
  email?: string | null;
  phoneNumber?: string | null;
  corePhone?: string | null;
  displayName?: string;
  role: 'sub_admin' | 'user';
  grantedBy?: string | null;
  grantedAt?: string | null;
  updatedAt: string;
}

export const SUPER_ADMIN_UID = 'phone_237681356639';
export const SUPER_ADMIN_CORE9 = '681356639';
export const SUPER_ADMIN_PHONE = '+237681356639';
export const SUPER_ADMIN_DISPLAY = '+237 681 356 639';

/**
 * Extracts clean digits and all Cameroon / international phone variants
 * so that "690123456", "+237690123456", "237690123456", and "00237690123456"
 * always match the exact same user account.
 */
export function getPhoneVariants(rawPhone?: string | null): {
  cleanDigits: string;
  core9: string;
  internationalDigits: string;
  formattedPlus: string;
  allDigitVariants: string[];
} {
  if (!rawPhone) {
    return {
      cleanDigits: '',
      core9: '',
      internationalDigits: '',
      formattedPlus: '',
      allDigitVariants: [],
    };
  }

  let digits = rawPhone.replace(/^phone_/i, '').replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length > 9) {
    digits = digits.slice(1);
  }

  if (digits.length < 6) {
    return {
      cleanDigits: digits,
      core9: digits,
      internationalDigits: digits,
      formattedPlus: digits ? `+${digits}` : '',
      allDigitVariants: digits ? [digits] : [],
    };
  }

  // Cameroon 9-digit local mobile number (starts with 6 or 2)
  let internationalDigits = digits;
  let core9 = digits;

  if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('2'))) {
    internationalDigits = `237${digits}`;
    core9 = digits;
  } else if (digits.length === 12 && digits.startsWith('237')) {
    internationalDigits = digits;
    core9 = digits.slice(3);
  } else if (digits.length > 9) {
    core9 = digits.slice(-9);
  }

  const variantsSet = new Set<string>();
  if (digits) variantsSet.add(digits);
  if (internationalDigits) variantsSet.add(internationalDigits);
  if (core9 && core9.length >= 8) variantsSet.add(core9);

  return {
    cleanDigits: digits,
    core9,
    internationalDigits,
    formattedPlus: internationalDigits ? `+${internationalDigits}` : '',
    allDigitVariants: Array.from(variantsSet),
  };
}

/**
 * Checks if two user/sub-admin objects refer to the same person by UID, email, or phone number.
 */
export function isSameUserIdentity(
  a: { uid?: string | null; email?: string | null; phoneNumber?: string | null },
  b: { uid?: string | null; email?: string | null; phoneNumber?: string | null; corePhone?: string | null }
): boolean {
  if (a.uid && b.uid && a.uid.toLowerCase() === b.uid.toLowerCase()) {
    return true;
  }

  // If both are phone accounts with distinct UIDs (e.g. phone_237690376452 vs phone_237690376453), they are strictly DIFFERENT users!
  const isPhoneUidA = Boolean(a.uid && a.uid.toLowerCase().startsWith('phone_'));
  const isPhoneUidB = Boolean(b.uid && b.uid.toLowerCase().startsWith('phone_'));
  if (isPhoneUidA && isPhoneUidB && a.uid!.toLowerCase() !== b.uid!.toLowerCase()) {
    return false;
  }

  const emailA = (a.email || '').trim().toLowerCase();
  const emailB = (b.email || '').trim().toLowerCase();
  if (emailA && emailB && !emailA.endsWith('@thiboost.user') && !emailA.endsWith('@client.thiboost') && emailA === emailB) {
    return true;
  }

  const phoneA = getPhoneVariants(isPhoneUidA ? a.uid : a.phoneNumber);
  const phoneB = getPhoneVariants(isPhoneUidB ? b.uid : (b.phoneNumber || b.corePhone));

  if (phoneA.core9 && phoneB.core9 && phoneA.core9.length >= 8 && phoneA.core9 === phoneB.core9) {
    return true;
  }
  if (
    phoneA.internationalDigits &&
    phoneB.internationalDigits &&
    phoneA.internationalDigits.length >= 8 &&
    phoneA.internationalDigits === phoneB.internationalDigits
  ) {
    return true;
  }

  return false;
}

/**
 * Synchronizes a user's Sub-Admin (Admin Adjoint) status across:
 * 1. Backend server (/api/admin/sub-admins)
 * 2. Firestore `sub_admins` collection
 * 3. Firestore `users` collection (all matching documents by UID, email, or phone variant)
 * 4. Firestore `phone_accounts` collection (all phone variants: with and without country code)
 */
export async function syncSubAdminRoleEverywhere(
  targetUser: UserAccount,
  nextRole: 'sub_admin' | 'user',
  grantedBy: string
): Promise<void> {
  const now = new Date().toISOString();
  const cleanEmail = targetUser.email ? targetUser.email.trim().toLowerCase() : null;
  const phoneInfo = getPhoneVariants(
    targetUser.phoneNumber || (targetUser.uid.startsWith('phone_') ? targetUser.uid : '')
  );

  const canonicalPhone = phoneInfo.formattedPlus || targetUser.phoneNumber || undefined;
  const canonicalUid =
    targetUser.uid ||
    (phoneInfo.internationalDigits
      ? `phone_${phoneInfo.internationalDigits}`
      : cleanEmail
      ? `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`
      : `subadmin_${Date.now()}`);

  const rolePatch = {
    role: nextRole,
    subAdminGrantedBy: nextRole === 'sub_admin' ? grantedBy : null,
    subAdminGrantedAt: nextRole === 'sub_admin' ? now : null,
    updatedAt: now,
  };

  // 1. Sync with Backend API (persisted on server disk)
  try {
    await authFetch('/api/admin/sub-admins', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        uid: canonicalUid,
        email: cleanEmail,
        phoneNumber: canonicalPhone || null,
        corePhone: phoneInfo.core9 || null,
        displayName: targetUser.displayName || cleanEmail || canonicalPhone || 'Admin Adjoint',
        role: nextRole,
        grantedBy: nextRole === 'sub_admin' ? grantedBy : null,
      }),
    });
  } catch (e) {
    console.warn('Backend sub-admin sync notice:', e);
  }

  // 2. Update primary targetUser.uid in `users`
  try {
    await setDoc(
      doc(firestoreDb, 'users', canonicalUid),
      {
        uid: canonicalUid,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(canonicalPhone ? { phoneNumber: canonicalPhone } : {}),
        ...(phoneInfo.internationalDigits ? { phoneClean: phoneInfo.internationalDigits } : {}),
        displayName: targetUser.displayName || (canonicalPhone ? `Membre ${canonicalPhone}` : 'Utilisateur'),
        ...rolePatch,
      },
      { merge: true }
    );
  } catch (e) {
    console.warn('Primary users doc sub-admin sync notice:', e);
  }

  // 3. Update all phone variants in `users` and `phone_accounts`
  if (phoneInfo.allDigitVariants.length > 0) {
    for (const variantDigits of phoneInfo.allDigitVariants) {
      try {
        await setDoc(
          doc(firestoreDb, 'phone_accounts', variantDigits),
          {
            uid: `phone_${phoneInfo.internationalDigits || variantDigits}`,
            phoneNumber: canonicalPhone || `+${variantDigits}`,
            phoneClean: variantDigits,
            displayName: targetUser.displayName || `Membre ${canonicalPhone || variantDigits}`,
            ...rolePatch,
          },
          { merge: true }
        );
      } catch (e) {}

      try {
        await setDoc(
          doc(firestoreDb, 'users', `phone_${variantDigits}`),
          {
            uid: `phone_${variantDigits}`,
            phoneNumber: canonicalPhone || `+${variantDigits}`,
            phoneClean: variantDigits,
            displayName: targetUser.displayName || `Membre ${canonicalPhone || variantDigits}`,
            ...rolePatch,
          },
          { merge: true }
        );
      } catch (e) {}
    }
  }

  // 4. Scan existing `users` and `phone_accounts` in Firestore to update any other document belonging to this email or phone
  try {
    const usersSnap = await getDocs(collection(firestoreDb, 'users'));
    const updatePromises: Promise<any>[] = [];

    usersSnap.forEach((d) => {
      const data = d.data();
      if (
        isSameUserIdentity(
          { uid: d.id, email: data.email, phoneNumber: data.phoneNumber || data.phoneClean },
          { uid: canonicalUid, email: cleanEmail, phoneNumber: canonicalPhone, corePhone: phoneInfo.core9 }
        )
      ) {
        updatePromises.push(setDoc(doc(firestoreDb, 'users', d.id), rolePatch, { merge: true }));
      }
    });

    const phoneSnap = await getDocs(collection(firestoreDb, 'phone_accounts'));
    phoneSnap.forEach((pd) => {
      const pData = pd.data();
      if (
        isSameUserIdentity(
          { uid: pData.uid || `phone_${pd.id}`, email: pData.email, phoneNumber: pData.phoneNumber || pData.phoneClean || pd.id },
          { uid: canonicalUid, email: cleanEmail, phoneNumber: canonicalPhone, corePhone: phoneInfo.core9 }
        )
      ) {
        updatePromises.push(setDoc(doc(firestoreDb, 'phone_accounts', pd.id), rolePatch, { merge: true }));
      }
    });

    await Promise.allSettled(updatePromises);
  } catch (e) {
    console.warn('Firestore multi-doc sub-admin sync notice:', e);
  }
}

export function isSuperAdminIdentity(
  account?: { uid?: string | null; email?: string | null; phoneNumber?: string | null } | null
): boolean {
  if (!account) return false;
  const cleanUid = String(account.uid || '').trim().toLowerCase();
  if (cleanUid === SUPER_ADMIN_UID.toLowerCase()) return true;
  const phoneInfo = getPhoneVariants(cleanUid.startsWith('phone_') ? cleanUid : account.phoneNumber);
  return phoneInfo.core9 === SUPER_ADMIN_CORE9;
}

export function isSuperAdminAccount(
  account?: { uid?: string | null; email?: string | null; phoneNumber?: string | null; role?: string | null } | null
): boolean {
  if (!account || account.role !== 'admin') return false;
  return isSuperAdminIdentity(account);
}

/**
 * Checks whether a user account has been granted `sub_admin` (or `admin`)
 * across the backend server and Firestore (`users` and `phone_accounts`),
 * and heals the user's primary Firestore documents if needed.
 */
export async function resolveEffectiveUserRole(account: {
  uid: string;
  email?: string | null;
  phoneNumber?: string | null;
  role?: 'user' | 'admin' | 'sub_admin';
}): Promise<'user' | 'admin' | 'sub_admin'> {
  const isPhoneAccountUid = Boolean(account.uid && account.uid.toLowerCase().startsWith('phone_'));
  const cleanEmail = account.email ? account.email.trim().toLowerCase() : null;

  // Sole Principal Admin: phone account 681356639 (only when server-verified as admin)
  if (isSuperAdminAccount(account)) {
    return 'admin';
  }

  const phoneInfo = getPhoneVariants(
    isPhoneAccountUid ? account.uid : (account.phoneNumber || '')
  );

  // 1. Check backend authoritative `/api/admin/sub-admins/check`
  let serverExplicitlyConfirmedUser = false;
  try {
    const res = await authFetch('/api/admin/sub-admins/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: account.uid,
        email: cleanEmail,
        phoneNumber: isPhoneAccountUid ? phoneInfo.formattedPlus : (account.phoneNumber || phoneInfo.formattedPlus || null),
        corePhone: phoneInfo.core9 || null,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.authenticated !== false) {
        if (data.isSuperAdmin || (data.role === 'admin' && isSuperAdminIdentity(account))) {
          return 'admin';
        }
        if (data.found) {
          if (data.role === 'sub_admin') {
            // Heal Firestore doc if needed
            setDoc(doc(firestoreDb, 'users', account.uid), { role: 'sub_admin' }, { merge: true }).catch(() => {});
            if (phoneInfo.internationalDigits) {
              setDoc(
                doc(firestoreDb, 'phone_accounts', phoneInfo.internationalDigits),
                { role: 'sub_admin' },
                { merge: true }
              ).catch(() => {});
            }
            return 'sub_admin';
          } else if (data.role === 'user') {
            serverExplicitlyConfirmedUser = true;
          }
        } else if (data.authenticated === true && data.found === false) {
          serverExplicitlyConfirmedUser = true;
        }
      }
    }
  } catch (e) {}

  // If the server check did not explicitly authenticate & confirm a downgrade, keep any existing privileged role
  if (!serverExplicitlyConfirmedUser && (account.role === 'admin' || account.role === 'sub_admin')) {
    if (account.role === 'admin' && isSuperAdminIdentity(account)) {
      return 'admin';
    }
    if (account.role === 'sub_admin') {
      return 'sub_admin';
    }
  }

  // 2. Check Firestore `users` and `phone_accounts` across exact phone variants or email
  try {
    // Direct check on primary UID
    const directSnap = await getDoc(doc(firestoreDb, 'users', account.uid));
    if (directSnap.exists()) {
      const dData = directSnap.data();
      if (dData?.role === 'sub_admin') {
        return 'sub_admin';
      }
      if (dData?.role === 'admin' && isSuperAdminIdentity(account)) {
        return 'admin';
      }
    }

    // Check exact phone variants of THIS user's phone UID
    for (const variant of phoneInfo.allDigitVariants) {
      const pSnap = await getDoc(doc(firestoreDb, 'phone_accounts', variant));
      if (pSnap.exists() && pSnap.data()?.role === 'sub_admin') {
        setDoc(doc(firestoreDb, 'users', account.uid), { role: 'sub_admin' }, { merge: true }).catch(() => {});
        return 'sub_admin';
      }
      const uPhoneSnap = await getDoc(doc(firestoreDb, 'users', `phone_${variant}`));
      if (uPhoneSnap.exists() && uPhoneSnap.data()?.role === 'sub_admin') {
        setDoc(doc(firestoreDb, 'users', account.uid), { role: 'sub_admin' }, { merge: true }).catch(() => {});
        return 'sub_admin';
      }
    }

    // Check by email ONLY if this is NOT a phone account (or if email is explicitly registered as sub_admin)
    if (!isPhoneAccountUid && cleanEmail && !cleanEmail.endsWith('@thiboost.user') && !cleanEmail.endsWith('@client.thiboost')) {
      const emailKeyUid = `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
      const emailKeySnap = await getDoc(doc(firestoreDb, 'users', emailKeyUid));
      if (emailKeySnap.exists() && emailKeySnap.data()?.role === 'sub_admin') {
        setDoc(doc(firestoreDb, 'users', account.uid), { role: 'sub_admin' }, { merge: true }).catch(() => {});
        return 'sub_admin';
      }

      const qEmail = query(collection(firestoreDb, 'users'), where('email', '==', cleanEmail));
      const snapEmail = await getDocs(qEmail);
      for (const d of snapEmail.docs) {
        if (d.data()?.role === 'sub_admin') {
          setDoc(doc(firestoreDb, 'users', account.uid), { role: 'sub_admin' }, { merge: true }).catch(() => {});
          return 'sub_admin';
        }
      }
    }
  } catch (e) {}

  if (serverExplicitlyConfirmedUser) {
    return 'user';
  }
  return account.role === 'admin' && isSuperAdminIdentity(account)
    ? 'admin'
    : account.role === 'sub_admin'
    ? 'sub_admin'
    : 'user';
}
