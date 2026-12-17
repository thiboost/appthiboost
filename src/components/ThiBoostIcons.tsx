import React from 'react';

export interface ThiBoostIconProps {
  className?: string;
  accentColor?: string;
}

/**
 * Custom Thiboost NP Icon Suite
 * Visual DNA: Architectural precision + duotone structural geometry + metallic Thiboost Gold (#F59E0B / #FBBF24) accents.
 */

export const IconQuickOrder: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Outer kinetic launch frame */}
    <path
      d="M13.2 2.5L5.2 13.1C4.75 13.7 5.18 14.5 5.93 14.5H11.2L9.8 21.5L18.8 10.4C19.27 9.81 18.85 9 18.1 9H12.7L13.2 2.5Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Metallic gold core spark */}
    <path
      d="M12.6 5.2L8.4 11.4H12.5L11.7 17.6L16.3 11.3H12.2L12.6 5.2Z"
      fill={accentColor}
    />
    {/* Speed tail accent */}
    <path
      d="M3.5 7.5H6.5M2.5 10.5H5"
      stroke={accentColor}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

export const IconOrdersTrack: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Isometric crate / parcel body */}
    <path
      d="M12 2.8L20 7.2V16.8L12 21.2L4 16.8V7.2L12 2.8Z"
      fill="currentColor"
      fillOpacity="0.12"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path
      d="M4 7.2L12 11.6L20 7.2M12 11.6V21.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Gold seal ribbon across top lid */}
    <path
      d="M8.2 4.9L16 9.3V12.6"
      stroke={accentColor}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Live check badge */}
    <circle cx="17.5" cy="17.5" r="3.5" fill={accentColor} />
    <path
      d="M16.1 17.5L17.1 18.5L19 16.5"
      stroke="#0F172A"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconCatalogGrid: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Three structural tiles */}
    <rect
      x="3.2"
      y="3.2"
      width="7.6"
      height="7.6"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <rect
      x="3.2"
      y="13.2"
      width="7.6"
      height="7.6"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <rect
      x="13.2"
      y="13.2"
      width="7.6"
      height="7.6"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    {/* Featured metallic gold diamond tile */}
    <rect
      x="13.2"
      y="3.2"
      width="7.6"
      height="7.6"
      rx="2.2"
      fill={accentColor}
    />
    <path
      d="M17 5.2L18.4 7L17 8.8L15.6 7L17 5.2Z"
      fill="#0F172A"
    />
  </svg>
);

export const IconWalletGold: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Top card peeking out */}
    <path
      d="M5.5 7V5.4C5.5 4.35 6.35 3.5 7.4 3.5H17.5C18.33 3.5 19 4.17 19 5V7"
      stroke={accentColor}
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    {/* Leather wallet body */}
    <rect
      x="2.8"
      y="6.8"
      width="18.4"
      height="13.7"
      rx="3.2"
      fill="currentColor"
      fillOpacity="0.13"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    {/* Gold clasp pocket */}
    <path
      d="M14.8 11.2H21.2V16.2H14.8C13.42 16.2 12.3 15.08 12.3 13.7C12.3 12.32 13.42 11.2 14.8 11.2Z"
      fill={accentColor}
    />
    <circle cx="15.2" cy="13.7" r="1.15" fill="#0F172A" />
  </svg>
);

export const IconLoyaltyCrown: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Sovereign faceted crown */}
    <path
      d="M3.2 8.5L7.6 12.3L12 5L16.4 12.3L20.8 8.5L19.1 17.5C18.98 18.18 18.38 18.67 17.68 18.67H6.32C5.62 18.67 5.02 18.18 4.9 17.5L3.2 8.5Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Gold crown base bar */}
    <rect x="5" y="19.6" width="14" height="2" rx="1" fill={accentColor} />
    {/* Gold jewels at peaks */}
    <circle cx="12" cy="4.4" r="1.45" fill={accentColor} />
    <circle cx="3.2" cy="7.8" r="1.1" fill={accentColor} />
    <circle cx="20.8" cy="7.8" r="1.1" fill={accentColor} />
    {/* Center diamond */}
    <path d="M12 11.2L13.7 13.4L12 15.6L10.3 13.4L12 11.2Z" fill={accentColor} />
  </svg>
);

export const IconReferralGift: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Gift box container */}
    <rect
      x="4.2"
      y="10.8"
      width="15.6"
      height="9.7"
      rx="2"
      fill="currentColor"
      fillOpacity="0.13"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    {/* Lid */}
    <rect
      x="3"
      y="7.2"
      width="18"
      height="3.8"
      rx="1.2"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    {/* Gold vertical ribbon & knot */}
    <rect x="10.9" y="7.4" width="2.2" height="13" fill={accentColor} />
    <path
      d="M12 7.2C12 7.2 8.2 7.2 7.2 5.4C6.55 4.2 7.6 3 9 3.4C10.55 3.85 12 7.2 12 7.2ZM12 7.2C12 7.2 15.8 7.2 16.8 5.4C17.45 4.2 16.4 3 15 3.4C13.45 3.85 12 7.2 12 7.2Z"
      stroke={accentColor}
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconApiBridge: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Hexagonal API node shell */}
    <path
      d="M12 2.4L20.3 7.2V16.8L12 21.6L3.7 16.8V7.2L12 2.4Z"
      fill="currentColor"
      fillOpacity="0.12"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Code brackets */}
    <path
      d="M8.8 9.2L6.2 12L8.8 14.8M15.2 9.2L17.8 12L15.2 14.8"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Gold signal slash & core dot */}
    <path
      d="M13.2 8.2L10.8 15.8"
      stroke={accentColor}
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

export const IconAnalyticsChart: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Base axis */}
    <path
      d="M3.5 19.8H20.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    {/* Vertical bars */}
    <rect
      x="4.5"
      y="12.5"
      width="3.6"
      height="7.3"
      rx="1.1"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <rect
      x="10.2"
      y="9.2"
      width="3.6"
      height="10.6"
      rx="1.1"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    {/* Featured gold peak bar */}
    <rect x="15.9" y="5.5" width="3.8" height="14.3" rx="1.2" fill={accentColor} />
    {/* Rising trajectory vector */}
    <path
      d="M4.5 9.8L10.5 5.8L14.5 7.2L19.2 3.2"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="19.2" cy="3.2" r="1.4" fill={accentColor} />
  </svg>
);

export const IconSupportHeadset: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Acoustic headband */}
    <path
      d="M4.5 13V11.5C4.5 7.36 7.86 4 12 4C16.14 4 19.5 7.36 19.5 11.5V13"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    {/* Left & right ear cups */}
    <rect
      x="3.2"
      y="11.5"
      width="3.8"
      height="6.2"
      rx="1.8"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.65"
    />
    <rect
      x="17"
      y="11.5"
      width="3.8"
      height="6.2"
      rx="1.8"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.65"
    />
    {/* Gold microphone boom & node */}
    <path
      d="M18.8 17.7C18.5 19.7 16.7 20.6 13.6 20.6"
      stroke={accentColor}
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <rect x="10.2" y="19.2" width="3.8" height="2.6" rx="1.3" fill={accentColor} />
  </svg>
);

export const IconAdminVault: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Sovereign faceted shield */}
    <path
      d="M12 2.4L19.8 5.6V11.4C19.8 16.25 16.45 19.95 12 21.6C7.55 19.95 4.2 16.25 4.2 11.4V5.6L12 2.4Z"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Gold sovereign diamond core */}
    <path
      d="M12 7.2L15.4 10.6L12 15.8L8.6 10.6L12 7.2Z"
      fill={accentColor}
    />
    <circle cx="12" cy="10.8" r="1.2" fill="#0F172A" />
  </svg>
);

export const IconMobileApp: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Sleek smartphone frame */}
    <rect
      x="6.2"
      y="2.5"
      width="11.6"
      height="19"
      rx="2.8"
      fill="currentColor"
      fillOpacity="0.12"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    {/* Dynamic island notch */}
    <rect x="10" y="4.3" width="4" height="1.2" rx="0.6" fill="currentColor" />
    {/* Gold app download arrow badge inside screen */}
    <circle cx="12" cy="12" r="3.6" fill={accentColor} />
    <path
      d="M12 10.2V13.6M10.6 12.3L12 13.8L13.4 12.3"
      stroke="#0F172A"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconRefillShield: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Outer protective shield */}
    <path
      d="M12 2.6L19.4 5.5V11.3C19.4 16.1 16.2 19.8 12 21.4C7.8 19.8 4.6 16.1 4.6 11.3V5.5L12 2.6Z"
      fill="currentColor"
      fillOpacity="0.13"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Inner gold check & refill orbital */}
    <path
      d="M9.1 11.8L11.1 13.8L15.3 9.4"
      stroke={accentColor}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconPointsCoin: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Outer coin rim */}
    <circle
      cx="12"
      cy="12"
      r="9"
      fill={accentColor}
      fillOpacity="0.18"
      stroke={accentColor}
      strokeWidth="1.8"
    />
    {/* Inner minted ring */}
    <circle
      cx="12"
      cy="12"
      r="6.2"
      stroke={accentColor}
      strokeWidth="1.15"
      strokeDasharray="2 1.5"
    />
    {/* Central Thiboost diamond crest */}
    <path
      d="M12 7.8L14.8 12L12 16.2L9.2 12L12 7.8Z"
      fill={accentColor}
    />
  </svg>
);

export const IconDepositPlus: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="3"
      y="3"
      width="18"
      height="18"
      rx="5.5"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path
      d="M12 7.8V16.2M7.8 12H16.2"
      stroke={accentColor}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const IconCompassGuide: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="9"
      fill="currentColor"
      fillOpacity="0.12"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path
      d="M15.8 8.2L13.5 13.5L8.2 15.8L10.5 10.5L15.8 8.2Z"
      fill={accentColor}
      stroke={accentColor}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="1.2" fill="#0F172A" />
  </svg>
);

export const IconAccountUser: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle
      cx="12"
      cy="8"
      r="3.8"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path
      d="M4.8 19.6C5.6 16.3 8.45 14.4 12 14.4C15.55 14.4 18.4 16.3 19.2 19.6"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <circle cx="17.8" cy="6.2" r="1.9" fill={accentColor} />
  </svg>
);

export const IconSignInDoor: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M13 4.2H17.5C18.88 4.2 20 5.32 20 6.7V17.3C20 18.68 18.88 19.8 17.5 19.8H13"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <path
      d="M3.5 12H14.5M10.8 8.2L14.8 12L10.8 15.8"
      stroke={accentColor}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconBellAlert: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M18 14.8V10.5C18 7.19 15.31 4.5 12 4.5C8.69 4.5 6 7.19 6 10.5V14.8L4.2 17.3H19.8L18 14.8Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path
      d="M10 19.5C10.45 20.4 11.17 21 12 21C12.83 21 13.55 20.4 14 19.5"
      stroke={accentColor}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <circle cx="12" cy="3.2" r="1.2" fill={accentColor} />
  </svg>
);

export const IconWhatsAppExec: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Authentic crisp WhatsApp speech bubble */}
    <path
      d="M12.02 2.5C6.78 2.5 2.52 6.74 2.52 11.96C2.52 13.73 3.01 15.44 3.92 16.92L2.6 21.5L7.32 20.22C8.76 21.02 10.38 21.44 12.02 21.44C17.26 21.44 21.52 17.2 21.52 11.98C21.52 6.76 17.26 2.5 12.02 2.5Z"
      fill="#10B981"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Handset inside */}
    <path
      d="M9.15 8.15C8.92 7.64 8.68 7.63 8.46 7.62C8.28 7.61 8.07 7.61 7.86 7.61C7.65 7.61 7.31 7.69 7.03 8.01C6.75 8.33 5.95 9.07 5.95 10.59C5.95 12.11 7.05 13.58 7.21 13.79C7.36 14 9.35 17.22 12.5 18.46C15.12 19.49 15.65 19.29 16.22 19.24C16.79 19.19 18.06 18.48 18.32 17.74C18.58 17 18.58 16.37 18.5 16.24C18.42 16.11 18.21 16.03 17.9 15.87C17.59 15.72 16.06 14.96 15.77 14.86C15.49 14.75 15.28 14.7 15.07 15.01C14.87 15.32 14.27 16.03 14.09 16.24C13.91 16.45 13.73 16.47 13.42 16.32C13.11 16.16 12.11 15.84 10.92 14.77C10 13.95 9.38 12.93 9.2 12.62C9.02 12.31 9.18 12.14 9.34 11.98C9.48 11.84 9.65 11.61 9.81 11.43C9.96 11.25 10.02 11.12 10.12 10.91C10.23 10.7 10.17 10.52 10.09 10.36C10.01 10.21 9.41 8.7 9.15 8.15Z"
      fill="currentColor"
    />
  </svg>
);

export const IconEncryptedLock: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7.5 10.2V7.6C7.5 5.12 9.51 3.1 12 3.1C14.49 3.1 16.5 5.12 16.5 7.6V10.2"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <rect
      x="4.5"
      y="10.2"
      width="15"
      height="10.8"
      rx="3"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <circle cx="12" cy="14.7" r="1.6" fill={accentColor} />
    <path d="M12 16.3V18.2" stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const IconSimMailVault: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Chamfered SIM / digital identity chip frame */}
    <path
      d="M6.2 3.2H14.6L19.8 8.4V18.8C19.8 19.9 18.9 20.8 17.8 20.8H6.2C5.1 20.8 4.2 19.9 4.2 18.8V5.2C4.2 4.1 5.1 3.2 6.2 3.2Z"
      fill="currentColor"
      fillOpacity="0.13"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Metallic gold embedded SIM & signal core */}
    <rect
      x="7.4"
      y="10.2"
      width="9.2"
      height="7.2"
      rx="1.6"
      fill={accentColor}
      fillOpacity="0.22"
      stroke={accentColor}
      strokeWidth="1.5"
    />
    <path
      d="M10.4 10.2V17.4M13.6 10.2V17.4M7.4 13.8H16.6"
      stroke={accentColor}
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    {/* Top signal arc */}
    <path
      d="M8.5 7.2C10.1 6.1 12.1 6.1 13.7 7.2"
      stroke={accentColor}
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const IconBankCard: React.FC<ThiBoostIconProps> = ({
  className = 'w-4 h-4',
  accentColor = '#F59E0B',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="2.5"
      y="5"
      width="19"
      height="14"
      rx="2.8"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path d="M2.5 9.6H21.5" stroke="currentColor" strokeWidth="1.75" />
    <rect x="5.5" y="12.5" width="4.5" height="3.2" rx="0.8" fill={accentColor} fillOpacity="0.35" stroke={accentColor} strokeWidth="1.3" />
    <path d="M13.5 15.2H18.5" stroke={accentColor} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);


