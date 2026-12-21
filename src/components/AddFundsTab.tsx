import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Wallet,
  ShieldCheck,
  Zap,
  CheckCircle2,
  AlertCircle,
  FileText,
  RefreshCw,
  X,
  ShoppingBag,
  ChevronDown,
  ArrowRight,
  ExternalLink,
  Globe,
  Clock,
  Smartphone,
  Copy,
  Check,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Currency, WalletTransaction, UserAccount } from '../types';
import { formatCurrency, formatDate } from '../lib/formatters';
import { dispatchPaymentReceipt } from '../services/paymentEmailService';
import { PaymentIcon } from './PaymentIcon';
import { authFetch } from '../lib/authSession';
import { sanitizeSafeHttpUrl } from '../lib/urlSafety';

export type AutoPaymentProviderId = 'saspay' | 'manual';

interface AutoProviderOption {
  id: AutoPaymentProviderId;
  name: string;
  shortLabel: string;
  badge: string;
  description: string;
  supportedMethods: string[];
  currencyMode: 'fixed_1usd' | 'custom';
  fixedUSD?: number;
  fixedXAF?: number;
  minUSD: number;
  minFCFA: number;
  configured: boolean;
  requiresServerConfirmation: boolean;
  requiredEnvVars: string[];
}

interface ActiveAutoCheckoutSession {
  checkoutId: string;
  provider: AutoPaymentProviderId;
  providerName: string;
  sig: string;
  gateRedirectPath: string;
  amountUSD: number;
  bonusUSD: number;
  totalCreditedUSD: number;
  amountXAF: number;
  phoneNumber?: string;
  detectedOperator?: string;
  createdAt: string;
  redirectLaunched?: boolean;
}

interface AddFundsTabProps {
  balanceUSD: number;
  currency: Currency;
  transactions: WalletTransaction[];
  onDepositSuccess: (newBalanceUSD: number, txn: WalletTransaction) => void;
  onViewInvoice: (txn: WalletTransaction) => void;
  onGoToNewOrder?: () => void;
  currentUser?: UserAccount | null;
  onRequireAuth?: () => void;
  prefillAmountFCFA?: number | null;
  prefillReason?: string | null;
  onClearPrefill?: () => void;
}

interface CountryPhoneConfig {
  code: string;
  name: string;
  flag: string;
  dialCode: string;
  minDigits: number;
  maxDigits: number;
  example: string;
}

const COUNTRY_PHONE_CONFIGS: CountryPhoneConfig[] = [
  { code: 'CM', name: 'Cameroun', flag: '🇨🇲', dialCode: '237', minDigits: 9, maxDigits: 9, example: '690376452' },
  { code: 'CI', name: 'Côte d’Ivoire', flag: '🇨🇮', dialCode: '225', minDigits: 10, maxDigits: 10, example: '0701020304' },
  { code: 'SN', name: 'Sénégal', flag: '🇸🇳', dialCode: '221', minDigits: 9, maxDigits: 9, example: '771234567' },
  { code: 'GA', name: 'Gabon', flag: '🇬🇦', dialCode: '241', minDigits: 7, maxDigits: 8, example: '07412345' },
  { code: 'CG', name: 'Congo', flag: '🇨🇬', dialCode: '242', minDigits: 9, maxDigits: 9, example: '066123456' },
  { code: 'CD', name: 'RD Congo', flag: '🇨🇩', dialCode: '243', minDigits: 9, maxDigits: 9, example: '812345678' },
  { code: 'BJ', name: 'Bénin', flag: '🇧🇯', dialCode: '229', minDigits: 8, maxDigits: 10, example: '0197123456' },
  { code: 'TG', name: 'Togo', flag: '🇹🇬', dialCode: '228', minDigits: 8, maxDigits: 8, example: '90123456' },
  { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫', dialCode: '226', minDigits: 8, maxDigits: 8, example: '70123456' },
  { code: 'ML', name: 'Mali', flag: '🇲🇱', dialCode: '223', minDigits: 8, maxDigits: 8, example: '70123456' },
  { code: 'GN', name: 'Guinée', flag: '🇬🇳', dialCode: '224', minDigits: 9, maxDigits: 9, example: '620123456' },
  { code: 'NE', name: 'Niger', flag: '🇳🇪', dialCode: '227', minDigits: 8, maxDigits: 8, example: '90123456' },
  { code: 'TD', name: 'Tchad', flag: '🇹🇩', dialCode: '235', minDigits: 8, maxDigits: 8, example: '66123456' },
  { code: 'CF', name: 'Centrafrique', flag: '🇨🇫', dialCode: '236', minDigits: 8, maxDigits: 8, example: '75123456' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', dialCode: '234', minDigits: 10, maxDigits: 10, example: '8012345678' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', dialCode: '233', minDigits: 9, maxDigits: 9, example: '241234567' },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪', dialCode: '254', minDigits: 9, maxDigits: 10, example: '712345678' },
  { code: 'RW', name: 'Rwanda', flag: '🇷🇼', dialCode: '250', minDigits: 9, maxDigits: 9, example: '781234567' },
  { code: 'FR', name: 'France', flag: '🇫🇷', dialCode: '33', minDigits: 9, maxDigits: 9, example: '612345678' },
  { code: 'BE', name: 'Belgique', flag: '🇧🇪', dialCode: '32', minDigits: 8, maxDigits: 9, example: '470123456' },
  { code: 'CH', name: 'Suisse', flag: '🇨🇭', dialCode: '41', minDigits: 9, maxDigits: 9, example: '791234567' },
  { code: 'GB', name: 'Royaume-Uni', flag: '🇬🇧', dialCode: '44', minDigits: 10, maxDigits: 10, example: '7700900123' },
  { code: 'US', name: 'États-Unis / Canada', flag: '🇺🇸', dialCode: '1', minDigits: 10, maxDigits: 10, example: '2025550123' },
  { code: 'INTL', name: 'Autre pays', flag: '🌍', dialCode: '', minDigits: 7, maxDigits: 15, example: '212612345678' },
];

const SORTED_DIAL_COUNTRIES = [...COUNTRY_PHONE_CONFIGS]
  .filter((c) => c.dialCode.length > 0)
  .sort((a, b) => b.dialCode.length - a.dialCode.length);

function parseInitialCountryAndLocalPhone(rawPhone?: string): {
  countryCode: string;
  localNumber: string;
} {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) {
    return { countryCode: 'CM', localNumber: '' };
  }
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
    const matched = SORTED_DIAL_COUNTRIES.find((c) => digits.startsWith(c.dialCode));
    if (matched) {
      return {
        countryCode: matched.code,
        localNumber: digits.slice(matched.dialCode.length),
      };
    }
    return { countryCode: 'INTL', localNumber: digits };
  }
  const matchedPrefix = SORTED_DIAL_COUNTRIES.find(
    (c) => digits.startsWith(c.dialCode) && digits.length > c.maxDigits
  );
  if (matchedPrefix) {
    return {
      countryCode: matchedPrefix.code,
      localNumber: digits.slice(matchedPrefix.dialCode.length),
    };
  }
  return { countryCode: 'CM', localNumber: digits };
}

function buildCountryPhoneDetails(countryCode: string, localRaw: string) {
  const country =
    COUNTRY_PHONE_CONFIGS.find((c) => c.code === countryCode) || COUNTRY_PHONE_CONFIGS[0];
  const digits = (localRaw || '').replace(/\D/g, '');
  const hasInput = digits.length > 0;
  const isValid =
    hasInput && digits.length >= country.minDigits && digits.length <= country.maxDigits;
  const normalizedE164 = hasInput
    ? country.dialCode
      ? `+${country.dialCode}${digits}`
      : `+${digits}`
    : '';
  const formattedLocal =
    digits.length >= 6 ? digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim() : digits;
  const formattedDisplay = hasInput
    ? country.dialCode
      ? `+${country.dialCode} ${formattedLocal}`.trim()
      : `+${formattedLocal}`.trim()
    : '';

  return {
    country,
    hasInput,
    isValid,
    nationalNumber: digits,
    normalizedE164,
    formattedDisplay,
  };
}

const FALLBACK_PROVIDERS: AutoProviderOption[] = [
  {
    id: 'saspay',
    name: 'thiboostPay — Paiement Sécurisé',
    shortLabel: 'thiboostPay',
    badge: 'Mobile & Cartes',
    description:
      'Passerelle de paiement mobile et carte bancaire disponible selon votre pays.',
    supportedMethods: ['Paiement mobile & cartes bancaires'],
    currencyMode: 'custom',
    minUSD: 0.3333,
    minFCFA: 200,
    configured: true,
    requiresServerConfirmation: true,
    requiredEnvVars: ['SASPAY_API_KEY'],
  },
  {
    id: 'manual',
    name: 'Paiement manuel — OM & MOMO (Validation Admin)',
    shortLabel: 'Paiement manuel',
    badge: 'Validation manuelle',
    description:
      'Effectuez votre transfert sur OM (690376452 · SYMPLICE) ou MOMO (681356639 · Paul Thibault), puis soumettez votre référence pour validation par l’administrateur.',
    supportedMethods: ['OM : 690376452 (SYMPLICE) · MOMO : 681356639 (Paul Thibault)'],
    currencyMode: 'custom',
    minUSD: 0.3333,
    minFCFA: 200,
    configured: true,
    requiresServerConfirmation: true,
    requiredEnvVars: [],
  },
];

const MANUAL_PROVIDER_META: AutoProviderOption = FALLBACK_PROVIDERS[FALLBACK_PROVIDERS.length - 1];

const ACTIVE_CHECKOUT_STORAGE_KEY = 'thiboost_active_auto_checkout';
const EXCHANGE_RATE = 600;

export const AddFundsTab: React.FC<AddFundsTabProps> = ({
  balanceUSD,
  currency,
  transactions,
  onDepositSuccess,
  onViewInvoice,
  onGoToNewOrder,
  currentUser,
  onRequireAuth,
  prefillAmountFCFA,
  prefillReason,
  onClearPrefill,
}) => {
  const [providers, setProviders] = useState<AutoProviderOption[]>(FALLBACK_PROVIDERS);
  const [selectedProviderId, setSelectedProviderId] = useState<AutoPaymentProviderId>('saspay');
  const [amountInput, setAmountInput] = useState<string>(() =>
    prefillAmountFCFA && prefillAmountFCFA > 0 ? String(Math.round(prefillAmountFCFA)) : ''
  );
  const initialParsedPhone = parseInitialCountryAndLocalPhone(currentUser?.phoneNumber);
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(initialParsedPhone.countryCode);
  const [phoneNumberInput, setPhoneNumberInput] = useState<string>(initialParsedPhone.localNumber);

  // Automated checkout session state
  const [isInitiating, setIsInitiating] = useState<boolean>(false);
  const [isVerifyingStatus, setIsVerifyingStatus] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [orangeOtpInput, setOrangeOtpInput] = useState<string>('');
  const [manualOperator, setManualOperator] = useState<'OM' | 'MOMO'>('OM');
  const [copiedManualAccount, setCopiedManualAccount] = useState<'OM' | 'MOMO' | null>(null);
  const [manualReferenceInput, setManualReferenceInput] = useState<string>('');
  const [manualSenderNameInput, setManualSenderNameInput] = useState<string>('');

  const [activeCheckout, setActiveCheckout] = useState<ActiveAutoCheckoutSession | null>(() => {
    try {
      const saved =
        sessionStorage.getItem(ACTIVE_CHECKOUT_STORAGE_KEY) ||
        localStorage.getItem(ACTIVE_CHECKOUT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const createdMs = parsed?.createdAt ? new Date(parsed.createdAt).getTime() : 0;
        const isExpired = !createdMs || Date.now() - createdMs > 40 * 60 * 1000;
        if (!isExpired && parsed?.checkoutId && parsed?.sig && parsed?.gateRedirectPath) {
          return parsed;
        }
        sessionStorage.removeItem(ACTIVE_CHECKOUT_STORAGE_KEY);
        localStorage.removeItem(ACTIVE_CHECKOUT_STORAGE_KEY);
      }
    } catch {
      // ignore storage error
    }
    return null;
  });

  // Success modal state
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState<boolean>(false);
  const [submittedTxn, setSubmittedTxn] = useState<WalletTransaction | null>(null);
  const redirectSectionRef = useRef<HTMLDivElement | null>(null);
  const hasAutoFilledPhoneRef = useRef<boolean>(false);

  const isEmbeddedIframe = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (isEmbeddedIframe && activeCheckout && !activeCheckout.redirectLaunched && redirectSectionRef.current) {
      redirectSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isEmbeddedIframe, activeCheckout]);

  useEffect(() => {
    if (typeof prefillAmountFCFA === 'number' && prefillAmountFCFA > 0) {
      setAmountInput(String(Math.round(prefillAmountFCFA)));
      setCheckoutError(null);
      setStatusNotice(null);
    }
  }, [prefillAmountFCFA]);

  useEffect(() => {
    if (currentUser?.phoneNumber && !hasAutoFilledPhoneRef.current && !phoneNumberInput) {
      hasAutoFilledPhoneRef.current = true;
      const parsed = parseInitialCountryAndLocalPhone(currentUser.phoneNumber);
      setSelectedCountryCode(parsed.countryCode);
      setPhoneNumberInput(parsed.localNumber);
    }
  }, [currentUser?.phoneNumber, phoneNumberInput]);

  // Fetch live gateways catalog (thiboostPay + other configured gateways)
  useEffect(() => {
    let active = true;
    authFetch('/api/wallet/auto-providers')
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.success && Array.isArray(data.providers) && data.providers.length > 0) {
          const filtered: AutoProviderOption[] = data.providers
            .filter((p: AutoProviderOption) => p.id === 'saspay' || p.configured)
            .map((p: AutoProviderOption) =>
              p.id === 'saspay'
                ? {
                    ...p,
                    name: 'thiboostPay — Paiement Sécurisé',
                    shortLabel: 'thiboostPay',
                    description: 'Passerelle de paiement mobile et carte bancaire disponible selon votre pays.',
                    supportedMethods: ['Paiement mobile & cartes bancaires'],
                  }
                : {
                    ...p,
                    supportedMethods: ['Paiement mobile & cartes bancaires'],
                  }
            );
          if (filtered.length > 0) {
            setProviders([...filtered.filter((p) => p.id !== 'manual'), MANUAL_PROVIDER_META]);
          }
        }
      })
      .catch(() => {
        // retain fallback metadata
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedProvider =
    providers.find((p) => p.id === selectedProviderId) || providers[0];

  const phoneEntry = useMemo(
    () => buildCountryPhoneDetails(selectedCountryCode, phoneNumberInput),
    [selectedCountryCode, phoneNumberInput]
  );

  const handleLocalPhoneChange = (rawVal: string) => {
    const trimmed = rawVal.trim();
    if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
      const parsed = parseInitialCountryAndLocalPhone(trimmed);
      setSelectedCountryCode(parsed.countryCode);
      setPhoneNumberInput(parsed.localNumber);
    } else {
      let digits = trimmed.replace(/\D/g, '');
      const currentCountry = phoneEntry.country;
      if (
        currentCountry.dialCode &&
        digits.length > currentCountry.maxDigits &&
        digits.startsWith(currentCountry.dialCode)
      ) {
        digits = digits.slice(currentCountry.dialCode.length);
      }
      setPhoneNumberInput(digits.slice(0, 15));
    }
    setCheckoutError(null);
  };

  const effectiveFCFA = Math.max(0, Math.round(Number(amountInput) || 0));
  const baseUSD = Number((effectiveFCFA / EXCHANGE_RATE).toFixed(4));
  const totalCreditedUSD = baseUSD;

  const clearStoredCheckout = useCallback(() => {
    try {
      sessionStorage.removeItem(ACTIVE_CHECKOUT_STORAGE_KEY);
      localStorage.removeItem(ACTIVE_CHECKOUT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setActiveCheckout(null);
  }, []);

  const saveStoredCheckout = useCallback((sess: ActiveAutoCheckoutSession) => {
    setActiveCheckout(sess);
    try {
      const serialized = JSON.stringify(sess);
      sessionStorage.setItem(ACTIVE_CHECKOUT_STORAGE_KEY, serialized);
      localStorage.setItem(ACTIVE_CHECKOUT_STORAGE_KEY, serialized);
    } catch {
      // ignore
    }
  }, []);

  const finalizeCreditedTransaction = useCallback(
    (
      completedTxn: WalletTransaction,
      creditedAmountUSD: number,
      serverNewBalanceUSD?: number,
      alreadyCredited?: boolean
    ) => {
      const nextBalanceUSD =
        typeof serverNewBalanceUSD === 'number' && Number.isFinite(serverNewBalanceUSD)
          ? Number(serverNewBalanceUSD.toFixed(4))
          : alreadyCredited
          ? Number(balanceUSD.toFixed(4))
          : Number((balanceUSD + creditedAmountUSD).toFixed(4));
      clearStoredCheckout();
      setStatusNotice(null);
      setCheckoutError(null);
      setSubmittedTxn(completedTxn);

      if (currentUser?.email && currentUser.email.includes('@')) {
        dispatchPaymentReceipt({
          toEmail: currentUser.email,
          recipientName: currentUser?.displayName || 'Client ThiBoost',
          amountUSD: completedTxn.amountUSD,
          amountLocal: Math.round(completedTxn.amountUSD * EXCHANGE_RATE),
          currency: 'FCFA',
          paymentMethod: completedTxn.method,
          transactionId: completedTxn.id,
          invoiceNumber: completedTxn.invoiceNumber,
          newBalanceUSD: nextBalanceUSD,
          status: 'Completed',
          date: completedTxn.date,
        }).catch(() => {
          // background receipt notice
        });
      }

      onDepositSuccess(nextBalanceUSD, completedTxn);
      setIsSuccessModalOpen(true);
      confetti({ particleCount: 150, spread: 90, origin: { y: 0.5 } });
    },
    [balanceUSD, clearStoredCheckout, currentUser, onDepositSuccess]
  );

  // Poll server verification automatically when a redirect session has been launched
  useEffect(() => {
    if (!activeCheckout?.redirectLaunched || !currentUser?.uid) return;
    let active = true;
    let attempts = 0;

    const pollInterval = setInterval(async () => {
      if (!active || attempts >= 40) {
        clearInterval(pollInterval);
        return;
      }
      attempts += 1;
      try {
        const res = await authFetch(
          `/api/wallet/auto-checkout/status/${encodeURIComponent(activeCheckout.checkoutId)}?userId=${encodeURIComponent(
            currentUser.uid
          )}&sig=${encodeURIComponent(activeCheckout.sig)}`
        );
        const data = await res.json().catch(() => null);
        if (!active) return;

        if (res.ok && data?.credited && data?.transaction) {
          clearInterval(pollInterval);
          finalizeCreditedTransaction(
            data.transaction,
            Number(data.amountUSD || data.transaction.amountUSD || activeCheckout.totalCreditedUSD),
            typeof data.newBalanceUSD === 'number' ? data.newBalanceUSD : undefined,
            Boolean(data.alreadyCredited)
          );
        }
      } catch {
        // transient network error while polling
      }
    }, 3500);

    return () => {
      active = false;
      clearInterval(pollInterval);
    };
  }, [activeCheckout, currentUser?.uid, finalizeCreditedTransaction]);

  // Start automated checkout via thiboostPay & launch mandatory redirect
  const handleStartAutomatedPayment = async () => {
    setCheckoutError(null);
    setStatusNotice(null);

    if (!currentUser?.uid) {
      if (onRequireAuth) onRequireAuth();
      setCheckoutError('Veuillez vous connecter à votre compte avant de démarrer un paiement.');
      return;
    }

    if (effectiveFCFA < selectedProvider.minFCFA) {
      setCheckoutError(
        `Le montant minimum pour ${selectedProvider.shortLabel} est de ${selectedProvider.minFCFA} FCFA (~$${selectedProvider.minUSD.toFixed(
          2
        )} USD).`
      );
      return;
    }

    if (!phoneEntry.hasInput || !phoneEntry.isValid) {
      setCheckoutError(
        `Veuillez saisir un numéro de téléphone valide pour ${phoneEntry.country.name} (ex : ${phoneEntry.country.example}).`
      );
      return;
    }

    setIsInitiating(true);
    try {
      const effectiveEmail =
        currentUser.email ||
        (currentUser.phoneNumber
          ? `${currentUser.phoneNumber.replace('+', '')}@client.thiboost`
          : 'client@thiboost.online');

      // Manual deposit workflow (strictly Pending until admin approval)
      if (selectedProvider.id === 'manual') {
        const res = await authFetch('/api/wallet/manual-deposit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.uid,
            userEmail: effectiveEmail,
            phoneNumber: phoneEntry.normalizedE164,
            detectedCountry: phoneEntry.country.name,
            amountFCFA: effectiveFCFA,
            amountUSD: baseUSD,
            manualOperator,
            reference: manualReferenceInput.trim() || undefined,
            senderFullName: manualSenderNameInput.trim() || currentUser.displayName || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          if (onRequireAuth) onRequireAuth();
          throw new Error('Votre session a expiré. Veuillez vous reconnecter pour enregistrer votre paiement.');
        }
        if (!res.ok || !data.success || !data.transaction) {
          throw new Error(data.error || 'Impossible d’enregistrer votre demande de paiement manuel.');
        }

        clearStoredCheckout();
        setAmountInput('');
        setManualReferenceInput('');
        setSubmittedTxn(data.transaction);
        onDepositSuccess(balanceUSD, data.transaction);
        setStatusNotice(
          `Votre demande de paiement manuel de ${effectiveFCFA.toLocaleString('fr-FR')} FCFA (Réf : ${data.transaction.id}) a été transmise à l’administrateur pour validation.`
        );
        setIsSuccessModalOpen(true);
        return;
      }

      const res = await authFetch('/api/wallet/auto-checkout/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider.id,
          userId: currentUser.uid,
          userEmail: effectiveEmail,
          phoneNumber: phoneEntry.normalizedE164,
          detectedCountry: phoneEntry.country.name,
          otp: orangeOtpInput.trim() || undefined,
          amountFCFA: effectiveFCFA,
          amountUSD: baseUSD,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        if (onRequireAuth) onRequireAuth();
        throw new Error('Votre session a expiré. Veuillez vous reconnecter pour continuer le paiement.');
      }
      if (!res.ok || !data.success || !data.gateRedirectPath) {
        throw new Error(
          data.error || `Impossible de démarrer le paiement avec ${selectedProvider.shortLabel}.`
        );
      }

      const newSession: ActiveAutoCheckoutSession = {
        checkoutId: data.checkoutId,
        provider: data.provider,
        providerName: data.providerName || selectedProvider.shortLabel,
        sig: data.sig,
        gateRedirectPath: data.gateRedirectPath,
        amountUSD: data.amountUSD,
        bonusUSD: data.bonusUSD || 0,
        totalCreditedUSD: data.totalCreditedUSD,
        amountXAF: data.amountXAF,
        phoneNumber: phoneEntry.formattedDisplay,
        createdAt: new Date().toISOString(),
        redirectLaunched: !isEmbeddedIframe,
      };

      saveStoredCheckout(newSession);

      if (!isEmbeddedIframe) {
        window.location.assign(data.gateRedirectPath);
      } else {
        setStatusNotice(
          `Cliquez ci-dessous pour finaliser le paiement sur ${selectedProvider.shortLabel}.`
        );
      }
    } catch (err: any) {
      setCheckoutError(
        err?.message || 'Erreur lors de la préparation du paiement.'
      );
    } finally {
      setIsInitiating(false);
    }
  };

  // Status check button
  const handleCheckPlatformConfirmation = async (referenceOverride?: string) => {
    if (!activeCheckout || !currentUser?.uid) return;
    setCheckoutError(null);
    setStatusNotice(null);
    setIsVerifyingStatus(true);

    try {
      const res = await authFetch(
        `/api/wallet/auto-checkout/verify/${encodeURIComponent(activeCheckout.checkoutId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.uid,
            sig: activeCheckout.sig,
            reference: referenceOverride,
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        if (onRequireAuth) onRequireAuth();
        throw new Error('Votre session a expiré. Reconnectez-vous puis vérifiez votre paiement.');
      }
      if (!res.ok) {
        throw new Error(
          data.error || 'Paiement non encore confirmé.'
        );
      }

      if (data.credited && data.transaction) {
        finalizeCreditedTransaction(
          data.transaction,
          Number(data.amountUSD || data.transaction.amountUSD || activeCheckout.totalCreditedUSD),
          typeof data.newBalanceUSD === 'number' ? data.newBalanceUSD : undefined,
          Boolean(data.alreadyCredited)
        );
      } else {
        setStatusNotice(
          data.message ||
            'Paiement en attente de validation. Dès confirmation, votre solde sera mis à jour.'
        );
      }
    } catch (err: any) {
      setCheckoutError(
        err?.message || 'Impossible de confirmer le paiement pour le moment.'
      );
    } finally {
      setIsVerifyingStatus(false);
    }
  };

  const completedDepositsCount = transactions.filter(
    (t) => t.status === 'Completed' && (t.type === 'Deposit' || t.type === 'Bonus')
  ).length;

  return (
    <div className="space-y-6 animate-fade-in pb-12 max-w-4xl mx-auto">
      {/* 1. thiboostPay Wallet Overview Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 shadow-xl border border-emerald-500/20 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              <span>thiboostPay · Paiement Sécurisé</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Recharger votre compte
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              Choisissez votre mode de paiement, saisissez votre montant et réglez directement.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl px-5 py-4 min-w-[200px]">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-200 uppercase tracking-wider">
              <Wallet className="w-4 h-4 text-emerald-400" />
              <span>Solde Disponible</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white mt-1 tabular-nums">
              {formatCurrency(balanceUSD, currency)}
            </div>
            <div className="text-xs text-slate-300 mt-1 flex items-center justify-between gap-3">
              <span>≈ ${balanceUSD.toFixed(2)} USD</span>
              <span>
                {completedDepositsCount} dépôt{completedDepositsCount > 1 ? 's' : ''} validé
                {completedDepositsCount > 1 ? 's' : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Direct Payment Form */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-lg p-6 sm:p-8 space-y-6">
        {/* Step 1: Amount Entry with Quick Presets (1 USD = 600 FCFA, Min 200 FCFA) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
              1. Montant exact à payer
            </span>
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              1 $ USD = {EXCHANGE_RATE} FCFA
            </span>
          </div>

          {typeof prefillAmountFCFA === 'number' && prefillAmountFCFA > 0 && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200 min-w-0">
                <Zap className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="font-extrabold block">
                    Montant suggéré pour votre commande : {Math.round(prefillAmountFCFA).toLocaleString('fr-FR')} FCFA
                  </span>
                  {prefillReason && (
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block truncate">
                      {prefillReason}
                    </span>
                  )}
                </div>
              </div>
              {onClearPrefill && (
                <button
                  type="button"
                  onClick={onClearPrefill}
                  className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer shrink-0"
                  aria-label="Masquer la suggestion"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Quick-pick FCFA preset chips */}
          <div className="flex flex-wrap items-center gap-2">
            {[500, 1000, 2000, 5000, 10000, 25000].map((preset) => {
              const isSelected = effectiveFCFA === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAmountInput(String(preset));
                    setCheckoutError(null);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold tabular-nums border transition cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/60 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset.toLocaleString('fr-FR')} FCFA
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="auto-amount-fcfa-input"
                className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Montant en FCFA (min. {selectedProvider.minFCFA} FCFA)
              </label>
              <input
                id="auto-amount-fcfa-input"
                type="number"
                min={selectedProvider.minFCFA}
                step={1}
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setCheckoutError(null);
                }}
                placeholder={`Saisir le montant exact (min. ${selectedProvider.minFCFA} FCFA)`}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-base font-extrabold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none tabular-nums"
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-4 py-3 flex flex-col justify-center">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Montant exact crédité
              </span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                {effectiveFCFA > 0
                  ? `${effectiveFCFA.toLocaleString('fr-FR')} FCFA ($${totalCreditedUSD.toFixed(2)})`
                  : '$0.00 USD'}
              </span>
            </div>
          </div>
        </div>

        {/* Step 2: Payment Method Dropdown */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label
            htmlFor="auto-payment-method-select"
            className="flex items-center justify-between text-sm font-extrabold text-slate-900 dark:text-white"
          >
            <span className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              2. Moyen de paiement
            </span>
          </label>

          <div className="relative">
            <select
              id="auto-payment-method-select"
              value={selectedProviderId}
              onChange={(e) => {
                setSelectedProviderId(e.target.value as AutoPaymentProviderId);
                setCheckoutError(null);
                setStatusNotice(null);
              }}
              className="w-full appearance-none rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-4 py-4 pr-11 text-sm sm:text-base font-bold text-slate-900 dark:text-white focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none transition-all cursor-pointer"
            >
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                  {provider.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-5 h-5 text-slate-500 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5 flex items-center gap-3.5">
            <PaymentIcon
              operator={selectedProvider.id}
              className="w-10 h-10 rounded-xl shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                {selectedProvider.shortLabel}
              </div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {selectedProvider.supportedMethods.join(' · ')}
              </p>
            </div>
          </div>
        </div>

        {/* Step 3: Country-Based Phone Number Input (No operator proposals) */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="thiboostpay-phone-input"
              className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white"
            >
              <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              3. Pays et numéro de téléphone
            </label>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Choisissez le pays puis saisissez uniquement le numéro
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
            {/* Country Dropdown */}
            <div className="relative md:col-span-5">
              <label htmlFor="thiboostpay-country-select" className="sr-only">
                Pays du numéro
              </label>
              <select
                id="thiboostpay-country-select"
                value={selectedCountryCode}
                onChange={(e) => {
                  setSelectedCountryCode(e.target.value);
                  setCheckoutError(null);
                }}
                className="w-full h-full appearance-none rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-4 pr-10 py-3.5 text-sm font-bold text-slate-900 dark:text-white focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none transition-colors cursor-pointer"
              >
                {COUNTRY_PHONE_CONFIGS.map((c) => (
                  <option key={c.code} value={c.code} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                    {c.flag} {c.name} {c.dialCode ? `(+${c.dialCode})` : '(+)'}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Local Phone Input */}
            <div className="relative flex items-center md:col-span-7">
              <div className="absolute left-3.5 flex items-center gap-1.5 pointer-events-none select-none">
                <span className="text-base leading-none">{phoneEntry.country.flag}</span>
                <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300 border-r border-slate-300 dark:border-slate-600 pr-2">
                  {phoneEntry.country.dialCode ? `+${phoneEntry.country.dialCode}` : '+'}
                </span>
              </div>
              <input
                id="thiboostpay-phone-input"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={phoneNumberInput}
                onChange={(e) => handleLocalPhoneChange(e.target.value)}
                placeholder={`Ex: ${phoneEntry.country.example}`}
                className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-24 pr-16 py-3.5 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none transition-colors"
              />
              {phoneEntry.hasInput && (
                <div className="absolute right-3 flex items-center gap-1.5">
                  <span
                    className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                      phoneEntry.isValid
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {phoneEntry.isValid ? 'Valide' : `${phoneEntry.country.minDigits} chiffres`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPhoneNumberInput('')}
                    className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Effacer le numéro"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {phoneEntry.hasInput && (
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2 px-1">
              <span>{phoneEntry.country.flag}</span>
              <span>
                Numéro saisi pour {phoneEntry.country.name} :{' '}
                <strong className="text-slate-900 dark:text-white">{phoneEntry.formattedDisplay}</strong>
              </span>
            </div>
          )}

          {phoneEntry.country.code === 'BF' && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="text-xs text-amber-900 dark:text-amber-200 flex-1">
                <span className="font-extrabold block">Code OTP Burkina Faso (si requis)</span>
                <span>Optionnel : saisissez votre code OTP à 6 chiffres si votre paiement mobile le demande (montant multiple de 100).</span>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={orangeOtpInput}
                onChange={(e) => setOrangeOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="OTP 6 chiffres"
                className="w-full sm:w-40 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          )}

          {selectedProvider.id === 'manual' && (
            <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4 space-y-4">
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-extrabold">Paiement manuel — Comptes officiels de réception</p>
                <p>
                  Effectuez votre transfert vers l’un des deux numéros ci-dessous, sélectionnez le compte utilisé puis indiquez votre référence de transaction pour validation par l’administrateur.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* OM Account */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setManualOperator('OM')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setManualOperator('OM');
                    }
                  }}
                  className={`rounded-xl p-3.5 border-2 transition cursor-pointer flex flex-col justify-between gap-2 ${
                    manualOperator === 'OM'
                      ? 'bg-white dark:bg-slate-900 border-orange-500 shadow-xs ring-2 ring-orange-500/20'
                      : 'bg-white/70 dark:bg-slate-900/60 border-amber-200/80 dark:border-amber-800/50 hover:border-orange-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PaymentIcon operator="Orange Money" className="w-7 h-7 rounded-lg shrink-0" />
                      <span className="text-xs font-black text-orange-700 dark:text-orange-400">
                        OM (Orange Money)
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        manualOperator === 'OM'
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {manualOperator === 'OM' ? 'Sélectionné' : 'Choisir'}
                    </span>
                  </div>

                  <div className="space-y-0.5 pt-1">
                    <div className="text-base font-black font-mono text-slate-900 dark:text-white tracking-wide">
                      690376452
                    </div>
                    <div className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase">
                      Nom : SYMPLICE
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigator.clipboard?.writeText('690376452').catch(() => {});
                      setCopiedManualAccount('OM');
                      setTimeout(() => setCopiedManualAccount((prev) => (prev === 'OM' ? null : prev)), 2000);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800/60 hover:bg-orange-100 dark:hover:bg-orange-900/60 transition cursor-pointer"
                  >
                    {copiedManualAccount === 'OM' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Numéro copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier 690376452</span>
                      </>
                    )}
                  </button>
                </div>

                {/* MOMO Account */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setManualOperator('MOMO')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setManualOperator('MOMO');
                    }
                  }}
                  className={`rounded-xl p-3.5 border-2 transition cursor-pointer flex flex-col justify-between gap-2 ${
                    manualOperator === 'MOMO'
                      ? 'bg-white dark:bg-slate-900 border-amber-400 shadow-xs ring-2 ring-amber-400/25'
                      : 'bg-white/70 dark:bg-slate-900/60 border-amber-200/80 dark:border-amber-800/50 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PaymentIcon operator="MTN MoMo" className="w-7 h-7 rounded-lg shrink-0" />
                      <span className="text-xs font-black text-amber-700 dark:text-amber-300">
                        MOMO (MTN MoMo)
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        manualOperator === 'MOMO'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {manualOperator === 'MOMO' ? 'Sélectionné' : 'Choisir'}
                    </span>
                  </div>

                  <div className="space-y-0.5 pt-1">
                    <div className="text-base font-black font-mono text-slate-900 dark:text-white tracking-wide">
                      681356639
                    </div>
                    <div className="text-xs font-extrabold text-slate-700 dark:text-slate-300 capitalize">
                      Nom : paul thibault
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigator.clipboard?.writeText('681356639').catch(() => {});
                      setCopiedManualAccount('MOMO');
                      setTimeout(() => setCopiedManualAccount((prev) => (prev === 'MOMO' ? null : prev)), 2000);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-amber-100/80 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800/60 hover:bg-amber-200/80 dark:hover:bg-amber-900/60 transition cursor-pointer"
                  >
                    {copiedManualAccount === 'MOMO' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Numéro copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier 681356639</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="manual-deposit-ref-input" className="block text-[11px] font-bold text-amber-900 dark:text-amber-200 mb-1">
                    Référence de transaction (optionnel)
                  </label>
                  <input
                    id="manual-deposit-ref-input"
                    type="text"
                    value={manualReferenceInput}
                    onChange={(e) => setManualReferenceInput(e.target.value)}
                    placeholder="Ex: PP251201.1234.A56789"
                    className="w-full rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label htmlFor="manual-sender-name-input" className="block text-[11px] font-bold text-amber-900 dark:text-amber-200 mb-1">
                    Nom complet de l’expéditeur (optionnel)
                  </label>
                  <input
                    id="manual-sender-name-input"
                    type="text"
                    value={manualSenderNameInput}
                    onChange={(e) => setManualSenderNameInput(e.target.value)}
                    placeholder="Ex: Paul Nkosi"
                    className="w-full rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Error / Status Messages */}
        {checkoutError && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 flex items-start gap-3 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{checkoutError}</span>
          </div>
        )}

        {statusNotice && (
          <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-4 flex items-start gap-3 text-xs sm:text-sm font-semibold text-indigo-800 dark:text-indigo-200">
            <Clock className="w-5 h-5 shrink-0 mt-0.5 animate-pulse" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Active Redirect Session Box */}
        {activeCheckout && (
          <div
            ref={redirectSectionRef}
            className="rounded-2xl border-2 border-emerald-400 dark:border-emerald-500/60 bg-emerald-50/50 dark:bg-emerald-950/30 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Session prête · {activeCheckout.providerName}
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  Montant à régler : ${activeCheckout.amountUSD.toFixed(2)} USD ({activeCheckout.amountXAF.toLocaleString()} FCFA)
                  {activeCheckout.phoneNumber ? ` · ${activeCheckout.phoneNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={clearStoredCheckout}
                className="self-start text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 underline cursor-pointer"
              >
                Annuler cette session
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <a
                id="auto-checkout-redirect-link"
                href={
                  activeCheckout.gateRedirectPath.startsWith('/')
                    ? activeCheckout.gateRedirectPath
                    : sanitizeSafeHttpUrl(activeCheckout.gateRedirectPath) || '#'
                }
                target={isEmbeddedIframe ? '_blank' : '_self'}
                rel={isEmbeddedIframe ? 'noopener noreferrer' : undefined}
                onClick={() => {
                  saveStoredCheckout({ ...activeCheckout, redirectLaunched: true });
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-sm transition-all"
              >
                <span>Continuer vers {activeCheckout.providerName}</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              {activeCheckout.redirectLaunched && (
                <button
                  id="auto-checkout-verify-btn"
                  type="button"
                  onClick={() => handleCheckPlatformConfirmation()}
                  disabled={isVerifyingStatus}
                  className="inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-900 dark:text-white font-extrabold text-sm shadow-xs transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isVerifyingStatus ? 'animate-spin' : ''}`} />
                  <span>{isVerifyingStatus ? 'Vérification...' : 'Vérifier mon paiement'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Start Payment Action Button */}
        <button
          id="start-auto-payment-btn"
          type="button"
          onClick={handleStartAutomatedPayment}
          disabled={isInitiating}
          className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 hover:from-emerald-700 hover:to-indigo-700 text-white font-black text-base shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
        >
          {isInitiating ? (
            <>
              <RefreshCw className="w-5 h-5 animate-spin" />
              <span>Chargement du paiement...</span>
            </>
          ) : (
            <>
              <Zap className="w-5 h-5" />
              <span>
                {effectiveFCFA > 0
                  ? `Payer ${effectiveFCFA.toLocaleString()} FCFA ($${totalCreditedUSD.toFixed(2)})`
                  : `Payer avec ${selectedProvider.shortLabel}`}
              </span>
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </div>

      {/* 3. Transaction History */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            <span>Historique des paiements et reçus</span>
          </h2>
          <span className="text-xs font-bold text-slate-500">
            {transactions.length} opération{transactions.length > 1 ? 's' : ''}
          </span>
        </div>

        {transactions.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
              Aucune transaction enregistrée pour le moment.
            </p>
            <button
              type="button"
              onClick={() => {
                const inputEl = document.getElementById('auto-amount-fcfa-input') as HTMLInputElement | null;
                if (inputEl) {
                  inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => inputEl.focus(), 180);
                }
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>Recharger maintenant</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {transactions.slice(0, 20).map((txn) => (
              <div
                key={txn.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <PaymentIcon operator={txn.method} className="w-9 h-9 rounded-xl shadow-2xs shrink-0" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {txn.method}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(txn.date)} · Réf: {txn.id}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-right">
                    <p
                      className={`text-sm font-black tabular-nums ${
                        txn.amountUSD >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {txn.amountUSD >= 0 ? '+' : ''}
                      {formatCurrency(txn.amountUSD, currency)}
                    </p>
                    <span
                      className={`inline-block text-[11px] font-bold ${
                        txn.status === 'Completed'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : txn.status === 'Pending'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {txn.status === 'Completed'
                        ? 'Confirmé'
                        : txn.status === 'Pending'
                        ? 'En attente'
                        : txn.status}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewInvoice(txn)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Reçu
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Success Modal */}
      {isSuccessModalOpen && submittedTxn && (
        <div
          onClick={() => setIsSuccessModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-emerald-500/30 space-y-5 relative animate-fade-in"
          >
            <button
              type="button"
              onClick={() => setIsSuccessModalOpen(false)}
              className="absolute right-4 top-4 p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto ${submittedTxn.status === 'Pending' ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400' : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'}`}>
              {submittedTxn.status === 'Pending' ? <Clock className="w-9 h-9" /> : <CheckCircle2 className="w-9 h-9" />}
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-xl font-black text-slate-900 dark:text-white">
                {submittedTxn.status === 'Pending' ? 'Demande envoyée !' : 'Paiement Confirmé !'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {submittedTxn.status === 'Pending'
                  ? 'Votre demande de paiement manuel est en attente de validation par l’administrateur.'
                  : 'Votre paiement a été validé et ajouté à votre solde.'}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Méthode</span>
                <span className="font-bold text-slate-900 dark:text-white">{submittedTxn.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {submittedTxn.status === 'Pending' ? 'Montant demandé' : 'Montant crédité'}
                </span>
                <span className={`font-black ${submittedTxn.status === 'Pending' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  +{formatCurrency(submittedTxn.amountUSD, currency)} (${submittedTxn.amountUSD.toFixed(2)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Statut</span>
                <span className={`font-bold ${submittedTxn.status === 'Pending' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {submittedTxn.status === 'Pending' ? 'En attente de validation' : 'Confirmé'}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              {onGoToNewOrder && (
                <button
                  type="button"
                  onClick={() => {
                    setIsSuccessModalOpen(false);
                    onGoToNewOrder();
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Commander maintenant</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  onViewInvoice(submittedTxn);
                }}
                className="py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Voir le reçu
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
