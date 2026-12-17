import React from 'react';

export interface PaymentIconProps {
  operator: string;
  className?: string;
  size?: number | string;
  variant?: 'badge' | 'glyph' | 'full';
}

/**
 * Normalizes payment operator strings into a canonical key
 */
export function getPaymentMethodKey(operator: string): string {
  const norm = (operator || '').toLowerCase();
  if (norm.includes('thiboostpay') || norm.includes('thiboost pay') || norm.includes('saspay')) return 'thiboostpay';
  if (norm.includes('fapshi')) return 'fapshi';
  if (norm.includes('paystack')) return 'paystack';
  if (norm.includes('flutterwave')) return 'flutterwave';
  if (norm.includes('cinetpay')) return 'cinetpay';
  if (norm.includes('manual') || norm.includes('manuel')) return 'manual';
  if (norm.includes('orange bank') || norm.includes('virement')) return 'orangebank';
  if (norm.includes('orange')) return 'orangemoney';
  if (norm.includes('mtn') || norm.includes('momo')) return 'mtnmomo';
  if (norm.includes('wave')) return 'wave';
  if (norm.includes('moov')) return 'moovmoney';
  if (norm.includes('airtel')) return 'airtelmoney';
  if (norm.includes('free money') || norm.includes('free')) return 'freemoney';
  if (norm.includes('visa')) return 'visa';
  if (norm.includes('mastercard')) return 'mastercard';
  if (norm.includes('stripe') || norm.includes('carte bancaire') || norm.includes('carte')) return 'card';
  if (norm.includes('apple pay') || norm.includes('apple')) return 'applepay';
  if (norm.includes('google pay') || norm.includes('gpay')) return 'googlepay';
  if (norm.includes('crypto') || norm.includes('bitcoin') || norm.includes('btc')) return 'bitcoin';
  if (norm.includes('usdt') || norm.includes('tether')) return 'usdt';
  if (norm.includes('telecel') || norm.includes('bintel')) return 'telecel';
  if (norm.includes('mvola')) return 'mvola';
  if (norm.includes('celtiis')) return 'celtiis';
  if (norm.includes('vodafone')) return 'vodafone';
  return 'default';
}

/**
 * Authentic vector logos for automated gateways and payment operators
 */
export const PaymentIcon: React.FC<PaymentIconProps> = ({
  operator,
  className = 'w-6 h-6 rounded-lg shadow-2xs shrink-0',
  size,
}) => {
  const key = getPaymentMethodKey(operator);
  const style = size ? { width: size, height: size } : undefined;

  switch (key) {
    case 'thiboostpay':
      return (
        <svg viewBox="0 0 40 40" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="thiboostPay">
          <defs>
            <linearGradient id="tbpBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="55%" stopColor="#1E1B4B" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="9" fill="url(#tbpBg)" />
          <rect x="2" y="2" width="36" height="36" rx="7.5" stroke="#10B981" strokeOpacity="0.45" strokeWidth="1.2" />
          <path d="M22.5 7L13 21.5H19.8L17.5 33L27 18.5H20.2L22.5 7Z" fill="#34D399" />
          <text x="20" y="36.2" textAnchor="middle" fill="#FFFFFF" fontSize="5.4" fontWeight="900" fontFamily="system-ui, sans-serif" letterSpacing="0.5">
            PAY
          </text>
        </svg>
      );

    case 'manual':
      return (
        <svg viewBox="0 0 40 40" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Paiement manuel">
          <rect width="40" height="40" rx="9" fill="#B45309" />
          <rect x="9" y="10" width="22" height="20" rx="3.5" fill="#FFFBEB" fillOpacity="0.18" stroke="#FEF3C7" strokeWidth="1.6" />
          <path d="M14 17H26M14 21.5H21.5M23.5 25L25.5 27L29 22.5" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'fapshi':
      return (
        <svg viewBox="0 0 40 40" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Fapshi">
          <rect width="40" height="40" rx="9" fill="#065F46" />
          <path d="M13 11H28V16H18V19H25V24H18V30H13V11Z" fill="#34D399" />
        </svg>
      );

    case 'paystack':
      return (
        <svg viewBox="0 0 40 40" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Paystack">
          <rect width="40" height="40" rx="9" fill="#011B33" />
          <rect x="9" y="10" width="22" height="3.5" rx="1.5" fill="#00C3F7" />
          <rect x="9" y="16.5" width="22" height="3.5" rx="1.5" fill="#00C3F7" />
          <rect x="9" y="23" width="22" height="3.5" rx="1.5" fill="#00C3F7" />
          <rect x="9" y="29" width="13" height="3.5" rx="1.5" fill="#00C3F7" />
        </svg>
      );

    case 'flutterwave':
      return (
        <svg viewBox="0 0 40 40" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Flutterwave">
          <rect width="40" height="40" rx="9" fill="#FFFBEB" stroke="#FDE68A" strokeWidth="1" />
          <path d="M10 26C14 14 22 10 30 14C24 18 20 23 18 30C15 28 12 27 10 26Z" fill="#F5A623" />
          <path d="M16 29C19 20 25 16 31 19C26 23 23 27 21 31L16 29Z" fill="#00AB4E" opacity="0.85" />
        </svg>
      );

    case 'cinetpay':
      return (
        <svg viewBox="0 0 40 40" className={className} style={style} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="CinetPay">
          <rect width="40" height="40" rx="9" fill="#064E3B" />
          <circle cx="20" cy="20" r="10" stroke="#10B981" strokeWidth="3.5" strokeDasharray="48 16" />
          <circle cx="20" cy="20" r="3.5" fill="#FFFFFF" />
        </svg>
      );
    // -------------------------------------------------------------------------
    // 1. ORANGE MONEY (Official bright orange #FF7900 + authentic dual-block / OM brand symbol)
    // -------------------------------------------------------------------------
    case 'orangemoney':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Orange Money"
        >
          {/* Orange Money vibrant background */}
          <rect width="40" height="40" rx="9" fill="#FF7900" />
          {/* Top-right subtle highlight */}
          <rect x="22" y="5" width="13" height="13" rx="2" fill="#FFA34D" opacity="0.3" />
          
          {/* Official Orange signature square & stylized 'money' symbol */}
          {/* Upper black bar */}
          <rect x="8" y="10" width="12" height="9" rx="2" fill="#000000" />
          {/* Overlapping white and black currency symbol / OM lettering */}
          <rect x="14" y="15" width="18" height="10" rx="2.5" fill="#FFFFFF" />
          <rect x="23" y="19" width="9" height="11" rx="2" fill="#000000" />

          {/* Clean 'OM' monogram inscribed */}
          <path
            d="M17 18.5C18.2 18.5 19.2 19.5 19.2 20.8C19.2 22.1 18.2 23.1 17 23.1C15.8 23.1 14.8 22.1 14.8 20.8C14.8 19.5 15.8 18.5 17 18.5Z"
            fill="#FF7900"
          />
          <text
            x="20"
            y="35"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="7"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.4"
          >
            MONEY
          </text>
        </svg>
      );

    // -------------------------------------------------------------------------
    // 2. MTN MoMo (Mobile Money - Official MTN Yellow #FFCC00 + Dark Navy MoMo logo)
    // -------------------------------------------------------------------------
    case 'mtnmomo':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="MTN Mobile Money MoMo"
        >
          {/* Official MTN signature yellow */}
          <rect width="40" height="40" rx="9" fill="#FFCC00" />
          
          {/* MTN Dark Navy Oval pill contour */}
          <path
            d="M20 7C11.7 7 5 11.2 5 16.5C5 21.8 11.7 26 20 26C28.3 26 35 21.8 35 16.5C35 11.2 28.3 7 20 7Z"
            stroke="#002B49"
            strokeWidth="2.5"
            fill="#FFCC00"
          />
          
          {/* MTN Text inside oval */}
          <text
            x="20"
            y="19"
            textAnchor="middle"
            fill="#002B49"
            fontSize="8.5"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.8"
          >
            MTN
          </text>

          {/* Signature 'MoMo' badge on lower section */}
          <rect x="7" y="24" width="26" height="12" rx="4" fill="#002B49" />
          <text
            x="20"
            y="32.5"
            textAnchor="middle"
            fill="#FFCC00"
            fontSize="7.5"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.5"
          >
            MoMo
          </text>
        </svg>
      );

    // -------------------------------------------------------------------------
    // 3. WAVE (Official Cyan #1DC3F2 + Authentic White & Orange Penguin Logo)
    // -------------------------------------------------------------------------
    case 'wave':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Wave Mobile Money"
        >
          {/* Wave Vibrant Sky Blue */}
          <rect width="40" height="40" rx="9" fill="#1DC3F2" />

          {/* Wave White Penguin Body */}
          <path
            d="M20 7C14.5 7 11 11.5 11 18C11 23.5 13 28 15 32C16.5 35 18 36 20 36C22 36 23.5 35 25 32C27 28 29 23.5 29 18C29 11.5 25.5 7 20 7Z"
            fill="#FFFFFF"
          />
          {/* Penguin Back / Shadow */}
          <path
            d="M20 7C14.8 7 11.5 11 11.5 17C11.5 20.5 12.8 24 14 27.5C13.2 25 12.5 22 12.5 18C12.5 12.5 15.5 8.5 20 8.5C24.5 8.5 27.5 12.5 27.5 18C27.5 22 26.8 25 26 27.5C27.2 24 28.5 20.5 28.5 17C28.5 11 25.2 7 20 7Z"
            fill="#0F172A"
            opacity="0.1"
          />
          {/* Cute Penguin Eyes */}
          <circle cx="16.5" cy="14" r="1.5" fill="#0F172A" />
          <circle cx="23.5" cy="14" r="1.5" fill="#0F172A" />
          <circle cx="16" cy="13.5" r="0.5" fill="#FFFFFF" />
          <circle cx="23" cy="13.5" r="0.5" fill="#FFFFFF" />

          {/* Orange Penguin Beak */}
          <path
            d="M18 17.5L20 20.5L22 17.5H18Z"
            fill="#FF8A00"
          />

          {/* White Belly Oval */}
          <ellipse cx="20" cy="26" rx="5.5" ry="6.5" fill="#FFFFFF" />
          <ellipse cx="20" cy="26" rx="4.5" ry="5.5" fill="#F0F9FF" />

          {/* Cute Orange Feet */}
          <ellipse cx="16.5" cy="35" rx="2.5" ry="1.2" fill="#FF8A00" />
          <ellipse cx="23.5" cy="35" rx="2.5" ry="1.2" fill="#FF8A00" />
        </svg>
      );

    // -------------------------------------------------------------------------
    // 4. MOOV MONEY (Flooz - Official Deep Blue #002060 + Orange Accent)
    // -------------------------------------------------------------------------
    case 'moovmoney':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Moov Money"
        >
          <rect width="40" height="40" rx="9" fill="#002060" />
          {/* Orange dynamic arc */}
          <path
            d="M8 22C12 12 28 10 32 18"
            stroke="#FF6B00"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <text
            x="20"
            y="26"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.5"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            moov
          </text>
          <text
            x="20"
            y="33.5"
            textAnchor="middle"
            fill="#FF8533"
            fontSize="6"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.5"
          >
            MONEY
          </text>
        </svg>
      );

    // -------------------------------------------------------------------------
    // 5. AIRTEL MONEY (Official Airtel Red #ED1C24 + Swirl)
    // -------------------------------------------------------------------------
    case 'airtelmoney':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Airtel Money"
        >
          <rect width="40" height="40" rx="9" fill="#ED1C24" />
          {/* Airtel 'a' swirl */}
          <path
            d="M20 9C14.5 9 10 13.5 10 19C10 24.5 14.5 29 20 29C23.5 29 26.5 27.2 28.2 24.5C27 24 25.5 24 24 24.8C23 25.5 21.6 26 20 26C16.1 26 13 22.9 13 19C13 15.1 16.1 12 20 12C23.9 12 27 15.1 27 19V29"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <text
            x="20"
            y="35"
            textAnchor="middle"
            fill="#FFEB3B"
            fontSize="6"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.5"
          >
            MONEY
          </text>
        </svg>
      );

    // -------------------------------------------------------------------------
    // 6. FREE MONEY (Senegal - Official Red & Cursive)
    // -------------------------------------------------------------------------
    case 'freemoney':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Free Money"
        >
          <rect width="40" height="40" rx="9" fill="#CD1425" />
          <text
            x="20"
            y="22"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="12"
            fontStyle="italic"
            fontWeight="900"
            fontFamily="serif"
          >
            free
          </text>
          <text
            x="20"
            y="32"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="6.5"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.6"
          >
            MONEY
          </text>
        </svg>
      );

    // -------------------------------------------------------------------------
    // 7. ORANGE BANK / VIREMENT DIRECT
    // -------------------------------------------------------------------------
    case 'orangebank':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Orange Bank"
        >
          <rect width="40" height="40" rx="9" fill="#1A1A1A" />
          <rect x="8" y="8" width="10" height="10" rx="2" fill="#FF7900" />
          <text
            x="28"
            y="17"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            BANK
          </text>
          <path
            d="M8 26H32M8 30H24"
            stroke="#94A3B8"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    // -------------------------------------------------------------------------
    // 8. VISA (Official Royal Blue & Golden V)
    // -------------------------------------------------------------------------
    case 'visa':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Visa"
        >
          <rect width="40" height="40" rx="9" fill="#1A1F71" />
          {/* Visa italic logotype */}
          <text
            x="20"
            y="25"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="13"
            fontWeight="900"
            fontStyle="italic"
            fontFamily="sans-serif"
            letterSpacing="1"
          >
            VISA
          </text>
          {/* Gold accent on V wing */}
          <path
            d="M8 17L12 25"
            stroke="#F7B600"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    // -------------------------------------------------------------------------
    // 9. MASTERCARD (Official Overlapping Red #EB001B & Orange/Yellow #F79E1B Circles)
    // -------------------------------------------------------------------------
    case 'mastercard':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Mastercard"
        >
          <rect width="40" height="40" rx="9" fill="#141414" />
          {/* Red Circle */}
          <circle cx="16" cy="20" r="9" fill="#EB001B" />
          {/* Orange/Yellow Circle */}
          <circle cx="24" cy="20" r="9" fill="#F79E1B" fillOpacity="0.95" />
          {/* Overlapping intersection */}
          <path
            d="M20 13.36C21.78 15.11 22.9 17.43 22.9 20C22.9 22.57 21.78 24.89 20 26.64C18.22 24.89 17.1 22.57 17.1 20C17.1 17.43 18.22 15.11 20 13.36Z"
            fill="#FF5F00"
          />
        </svg>
      );

    // -------------------------------------------------------------------------
    // 10. CARTE BANCAIRE / STRIPE / INTERNATIONAL
    // -------------------------------------------------------------------------
    case 'card':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Carte Bancaire Stripe"
        >
          <rect width="40" height="40" rx="9" fill="#635BFF" />
          {/* Card outline */}
          <rect x="7" y="11" width="26" height="18" rx="3" fill="#FFFFFF" fillOpacity="0.15" stroke="#FFFFFF" strokeWidth="1.5" />
          {/* Magnetic stripe */}
          <rect x="7" y="15" width="26" height="4" fill="#0F172A" />
          {/* Card chip */}
          <rect x="11" y="21" width="4.5" height="4" rx="1" fill="#FBBF24" />
          {/* Card numbers dot line */}
          <circle cx="19" cy="23" r="0.8" fill="#FFFFFF" />
          <circle cx="21" cy="23" r="0.8" fill="#FFFFFF" />
          <circle cx="23" cy="23" r="0.8" fill="#FFFFFF" />
          <circle cx="25" cy="23" r="0.8" fill="#FFFFFF" />
        </svg>
      );

    // -------------------------------------------------------------------------
    // 11. APPLE PAY
    // -------------------------------------------------------------------------
    case 'applepay':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Apple Pay"
        >
          <rect width="40" height="40" rx="9" fill="#000000" />
          {/* Apple glyph */}
          <path
            d="M14.5 15.5C14.5 13.8 15.8 12.8 15.9 12.7C15.1 11.5 13.8 11.3 13.4 11.3C12.3 11.2 11.2 12 10.6 12C10 12 9.1 11.3 8.3 11.3C7.2 11.3 6.1 11.9 5.5 13C4.3 15.1 5.2 18.2 6.3 19.8C6.9 20.6 7.5 21.5 8.4 21.5C9.2 21.5 9.6 21 10.6 21C11.6 21 11.9 21.5 12.8 21.5C13.7 21.5 14.3 20.7 14.8 19.9C15.4 19 15.7 18.1 15.8 18C15.7 18 14.5 17.5 14.5 15.5Z"
            fill="#FFFFFF"
            transform="translate(4, 2)"
          />
          <text
            x="26"
            y="24"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="10"
            fontWeight="bold"
            fontFamily="sans-serif"
          >
            Pay
          </text>
        </svg>
      );

    // -------------------------------------------------------------------------
    // 12. GOOGLE PAY
    // -------------------------------------------------------------------------
    case 'googlepay':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Google Pay"
        >
          <rect width="40" height="40" rx="9" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
          {/* Google multi-colored G */}
          <path
            d="M17 19.5V22.2H20.7C20.5 23.3 19.8 24.3 18.7 25C17.5 25.7 16 25.9 14.5 25.4C12.7 24.8 11.3 23.3 10.8 21.4C10.3 19.5 10.8 17.5 12.1 16.1C13.4 14.7 15.4 14.1 17.3 14.6C18.4 14.9 19.4 15.5 20.1 16.4L22.1 14.4C20.9 13.1 19.3 12.3 17.5 12C14.7 11.6 11.9 12.6 10 14.6C8.1 16.6 7.4 19.5 8.1 22.2C8.8 24.9 10.8 27.1 13.5 27.8C16.2 28.5 19.1 27.6 21 25.6C22.5 24 23.3 21.8 23.1 19.5H17Z"
            fill="#4285F4"
          />
          <text
            x="29"
            y="23"
            textAnchor="middle"
            fill="#5F6368"
            fontSize="9"
            fontWeight="bold"
            fontFamily="sans-serif"
          >
            Pay
          </text>
        </svg>
      );

    // -------------------------------------------------------------------------
    // 13. BITCOIN (Official Gold #F7931A & White ₿)
    // -------------------------------------------------------------------------
    case 'bitcoin':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Bitcoin Crypto"
        >
          <rect width="40" height="40" rx="9" fill="#F7931A" />
          <path
            d="M26.5 17C26.1 14.8 24.2 13.9 21.8 13.5L22.4 11H20.6L20 13.3C19.5 13.2 19 13.1 18.5 12.9L19.1 10.6H17.3L16.7 12.9C16.3 12.8 15.9 12.7 15.5 12.6L13.8 12.2L13.3 14.2C13.3 14.2 14.4 14.4 14.4 14.4C15 14.5 15.1 14.9 15.1 15.2L14.4 18.1C14.4 18.1 14.5 18.1 14.4 18.2L13.6 21.5C13.5 21.8 13.3 22 12.8 21.9C12.8 21.9 11.7 21.6 11.7 21.6L10.9 23.8L12.7 24.2C13.1 24.3 13.5 24.4 13.9 24.5L13.3 27H15.1L15.7 24.6C16.2 24.7 16.7 24.8 17.2 24.9L16.6 27.3H18.4L19 25C22.1 25.6 24.5 25.1 25.4 22.4C26.1 20.3 25.3 19 23.8 18.2C24.9 17.7 25.7 16.8 26.5 17ZM22.5 21.9C22 24.1 18.5 23.1 17.3 22.8L18.1 19.6C19.3 19.9 23 20.4 22.5 21.9ZM23 16.6C22.5 18.6 19.5 17.8 18.5 17.5L19.2 14.6C20.2 14.9 23.5 15.2 23 16.6Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    // -------------------------------------------------------------------------
    // 14. USDT / TETHER (Official Teal-Green #26A17B & White ₮)
    // -------------------------------------------------------------------------
    case 'usdt':
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Tether USDT"
        >
          <rect width="40" height="40" rx="9" fill="#26A17B" />
          <path
            d="M23.3 18.8C23.1 18.8 21.6 18.9 20 18.9C18.6 18.9 17.1 18.8 16.7 18.8C13.2 18.7 10.6 17.8 10.6 16.8C10.6 15.8 13.2 15 16.7 14.8V11H23.3V14.8C26.8 15 29.4 15.8 29.4 16.8C29.4 17.8 26.8 18.7 23.3 18.8ZM23.3 19.9C26.6 19.8 29.1 19 29.4 18V21.8C29.4 22.9 26.8 23.8 23.3 23.9V20C21.6 20.1 20 20.1 20 20.1C20 20.1 18.4 20.1 16.7 20V23.9C13.2 23.8 10.6 22.9 10.6 21.8V18C10.9 19 13.4 19.8 16.7 19.9V29H23.3V19.9Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    // -------------------------------------------------------------------------
    // DEFAULT GENERIC WALLET / PAYMENT BADGE
    // -------------------------------------------------------------------------
    default:
      return (
        <svg
          viewBox="0 0 40 40"
          className={className}
          style={style}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label={operator}
        >
          <rect width="40" height="40" rx="9" fill="#4F46E5" />
          <rect x="8" y="11" width="24" height="18" rx="3" fill="#FFFFFF" fillOpacity="0.2" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="25" cy="20" r="2.5" fill="#FFFFFF" />
          <path d="M12 17H18" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
};
