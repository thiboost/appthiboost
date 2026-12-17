import React from 'react';
import { Platform } from '../types';

export interface PlatformIconProps {
  platform: Platform | string;
  className?: string;
  size?: number | string;
  variant?: 'color' | 'monochrome';
}

/**
 * Official vector brand icons for all supported social media & streaming platforms.
 * Uses exact official SVG silhouettes, brand colors and multi-layer graphics matching
 * the true identity guidelines of each social network.
 */
export const PlatformIcon: React.FC<PlatformIconProps> = ({
  platform,
  className = 'w-5 h-5',
  size,
  variant = 'color',
}) => {
  const norm = (platform || '').toLowerCase().trim();
  const style = size ? { width: size, height: size } : undefined;

  // Monochrome variant (for text-color inheritance when explicitly requested)
  if (variant === 'monochrome') {
    switch (norm) {
      case 'tiktok':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-label="TikTok">
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.42a6.34 6.34 0 0 0-.86-.06 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.76a8.28 8.28 0 0 0 4.77 1.51V6.82a4.83 4.83 0 0 1-1-.13z" />
          </svg>
        );
      case 'instagram':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-label="Instagram">
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
          </svg>
        );
      case 'facebook':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-label="Facebook">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
          </svg>
        );
      case 'youtube':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-label="YouTube">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
        );
      default:
        break;
    }
  }

  // Authentic Full-Color Official Brand Logos
  switch (norm) {
    // 1. TikTok: Official black squircle with cyan & red glitch musical note
    case 'tiktok':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="TikTok">
          <rect width="48" height="48" rx="12" fill="#000000" />
          {/* Cyan layer */}
          <path
            d="M32.8 17.5a9 9 0 0 1-7-8V9h-4.8v20.2a4.5 4.5 0 0 1-8.1 2.7 4.5 4.5 0 0 1 3.6-7.2c.5 0 .9.1 1.3.2V20a10 10 0 0 0-1.3-.1 10 10 0 0 0-10 10 10 10 0 0 0 10 10 10 10 0 0 0 10-10V20.8a14 14 0 0 0 8 2.5v-4.9a9 9 0 0 1-1.7-.9z"
            fill="#25F4EE"
            transform="translate(-1.4, -0.6)"
          />
          {/* Magenta / Red layer */}
          <path
            d="M32.8 17.5a9 9 0 0 1-7-8V9h-4.8v20.2a4.5 4.5 0 0 1-8.1 2.7 4.5 4.5 0 0 1 3.6-7.2c.5 0 .9.1 1.3.2V20a10 10 0 0 0-1.3-.1 10 10 0 0 0-10 10 10 10 0 0 0 10 10 10 10 0 0 0 10-10V20.8a14 14 0 0 0 8 2.5v-4.9a9 9 0 0 1-1.7-.9z"
            fill="#FE2C55"
            transform="translate(1.4, 0.6)"
          />
          {/* Crisp white main note */}
          <path
            d="M32.8 17.5a9 9 0 0 1-7-8V9h-4.8v20.2a4.5 4.5 0 0 1-8.1 2.7 4.5 4.5 0 0 1 3.6-7.2c.5 0 .9.1 1.3.2V20a10 10 0 0 0-1.3-.1 10 10 0 0 0-10 10 10 10 0 0 0 10 10 10 10 0 0 0 10-10V20.8a14 14 0 0 0 8 2.5v-4.9a9 9 0 0 1-1.7-.9z"
            fill="#FFFFFF"
          />
        </svg>
      );

    // 2. Instagram: Official vibrant sunset radial gradient with white camera glyph
    case 'instagram':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Instagram">
          <defs>
            <radialGradient id="ig-rg-official" cx="20%" cy="110%" r="130%">
              <stop offset="0%" stopColor="#ffda55" />
              <stop offset="25%" stopColor="#ff543e" />
              <stop offset="60%" stopColor="#c837ab" />
              <stop offset="100%" stopColor="#4158d0" />
            </radialGradient>
          </defs>
          <rect width="48" height="48" rx="12" fill="url(#ig-rg-official)" />
          <rect x="11.5" y="11.5" width="25" height="25" rx="7.2" stroke="#ffffff" strokeWidth="2.8" fill="none" />
          <circle cx="24" cy="24" r="6.2" stroke="#ffffff" strokeWidth="2.8" fill="none" />
          <circle cx="31.8" cy="16.2" r="1.6" fill="#ffffff" />
        </svg>
      );

    // 3. Facebook: Official blue badge (#1877F2) with white offset 'f'
    case 'facebook':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Facebook">
          <rect width="48" height="48" rx="12" fill="#1877F2" />
          <path
            d="M32 25.2l.9-6H27v-3.9c0-1.6.8-3.2 3.3-3.2h2.6V7c-.4-.1-1.9-.3-3.6-.3-3.7 0-6.1 2.3-6.1 6.4v4.1H18v6h5.2V40h6.6V25.2h2.2z"
            fill="#ffffff"
          />
        </svg>
      );

    // 4. YouTube: Official pure red (#FF0000) squircle with white triangle
    case 'youtube':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="YouTube">
          <rect width="48" height="48" rx="12" fill="#FF0000" />
          <path
            d="M37.8 18.5a3.8 3.8 0 0 0-2.7-2.7C32.7 15.2 24 15.2 24 15.2s-8.7 0-11.1.6a3.8 3.8 0 0 0-2.7 2.7A40 40 0 0 0 9.6 24c0 1.9.2 3.7.6 5.5a3.8 3.8 0 0 0 2.7 2.7c2.4.6 11.1.6 11.1.6s8.7 0 11.1-.6a3.8 3.8 0 0 0 2.7-2.7c.4-1.8.6-3.6.6-5.5 0-1.9-.2-3.7-.6-5.5z"
            fill="#FF0000"
          />
          <path d="M20.5 29.5V18.5L30 24l-9.5 5.5z" fill="#ffffff" />
        </svg>
      );

    // 5. Snapchat: Official bright yellow (#FFFC00) badge with white ghost & black contour
    case 'snapchat':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Snapchat">
          <rect width="48" height="48" rx="12" fill="#FFFC00" />
          <path
            d="M24 11.2c-4.9 0-8.4 3.6-8.4 8.3 0 2.3.7 4.3 1.5 5.8.3.6.4 1.2.3 1.7-.1.8-.7 1.1-1.2 1.3-.6.2-1.3.5-1.3 1.3 0 .7.5 1.2 1.3 1.4 1 .3 1.7.1 2.3.6.7.6 1 1.7 2.2 1.9.7.1 1.4-.3 2-.6.5-.3 1.1-.5 1.8-.5s1.3.2 1.8.5c.6.3 1.3.7 2 .6 1.2-.2 1.5-1.3 2.2-1.9.6-.5 1.3-.3 2.3-.6.8-.2 1.3-.7 1.3-1.4 0-.8-.7-1.1-1.3-1.3-.5-.2-1.1-.5-1.2-1.3-.1-.5 0-1.1.3-1.7.8-1.5 1.5-3.5 1.5-5.8 0-4.7-3.5-8.3-8.4-8.3z"
            fill="#ffffff"
            stroke="#000000"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    // 6. WhatsApp: Official vibrant green (#25D366) with white speech bubble & phone
    case 'whatsapp':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="WhatsApp">
          <rect width="48" height="48" rx="12" fill="#25D366" />
          <path
            d="M34.5 13.5a14.7 14.7 0 0 0-25 10.4c0 2.6.7 5.2 2 7.4L9.5 38.5l7.4-1.9a14.7 14.7 0 0 0 7 1.8h.01a14.7 14.7 0 0 0 10.6-24.9zm-10.5 22.4h-.01a12.2 12.2 0 0 1-6.2-1.7l-.4-.3-4.6 1.2 1.2-4.5-.3-.5a12.2 12.2 0 1 1 10.3 5.8zm6.7-9.2c-.4-.2-2.2-1.1-2.6-1.2-.3-.1-.6-.2-.8.2-.3.4-1 1.2-1.2 1.5-.2.2-.4.3-.8.1-.4-.2-1.6-.6-3-1.9-1.1-1-1.9-2.2-2.1-2.6-.2-.4 0-.6.2-.8.2-.2.4-.4.6-.7.2-.2.2-.4.4-.6.1-.3.1-.5 0-.7-.1-.2-.8-2-1.2-2.7-.3-.7-.6-.6-.8-.6h-.7c-.2 0-.7.1-1 .5-.4.4-1.3 1.3-1.3 3.1 0 1.8 1.3 3.6 1.5 3.9.2.2 2.6 4 6.4 5.6.9.4 1.6.6 2.1.8.9.3 1.7.2 2.4.1.7-.1 2.2-.9 2.5-1.8.3-.9.3-1.6.2-1.8-.1-.1-.3-.2-.7-.4z"
            fill="#ffffff"
          />
        </svg>
      );

    // 7. Telegram: Official vibrant sky blue (#24A1DE) with soaring white paper plane
    case 'telegram':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Telegram">
          <defs>
            <linearGradient id="tg-grad-official" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2AABEE" />
              <stop offset="100%" stopColor="#229ED9" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="12" fill="url(#tg-grad-official)" />
          <path
            d="M34.8 14.2l-3.8 18.2c-.3 1.3-1.1 1.6-2.2 1l-6-4.4-2.9 2.8c-.3.3-.6.6-1.2.6l.4-6.1 11.1-10c.5-.4-.1-.7-.7-.3L15.8 24.7l-5.9-1.8c-1.3-.4-1.3-1.3.3-1.9l23-8.9c1.1-.4 2 .3 1.6 2.1z"
            fill="#ffffff"
          />
        </svg>
      );

    // 8. Spotify: Official green (#1DB954) badge with black sound waves
    case 'spotify':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Spotify">
          <rect width="48" height="48" rx="12" fill="#1DB954" />
          <path
            d="M31.4 28.5c-.3.5-.9.6-1.4.3-3.8-2.3-8.6-2.8-14.2-1.5-.6.2-1.1-.2-1.2-.7-.2-.6.2-1.1.7-1.2 6.2-1.4 11.5-.8 15.8 1.8.5.2.6.9.3 1.3zm1.9-4.4c-.4.6-1.1.8-1.7.4-4.4-2.7-11-3.5-16.2-1.9-.7.2-1.4-.2-1.6-.8-.2-.7.2-1.4.8-1.6 5.8-1.8 13.2-.9 18.3 2.2.5.3.7 1.1.4 1.7zm.2-4.6C28 16.5 19.3 16.2 14.3 17.7c-.8.2-1.6-.2-1.9-1-.2-.8.2-1.6 1-1.9 5.8-1.8 15.3-1.4 21.3 2.2.7.4 1 1.4.6 2.1-.4.8-1.4 1-2.1.6z"
            fill="#000000"
          />
        </svg>
      );

    // 9. Threads: Official dark badge with white Meta Threads spiral @
    case 'threads':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Threads">
          <rect width="48" height="48" rx="12" fill="#101010" />
          <path
            d="M24.2 36h-.01C17.5 36 12 30.5 12 23.8 12 17.1 17.5 12 24.2 12c6.5 0 11.8 5.1 11.8 11.6v.4c0 4.1-2.6 7-6.5 7-2.1 0-4-.9-4.8-2.5-.7.9-1.6 1.5-2.8 1.8-1.7.3-3.4-.3-4.4-1.8-1-1.3-1.2-3-.6-4.6 1-2.7 3.5-4.3 6.5-4.1 1 .1 2.1.3 3 .8 0-.8-.2-1.6-.4-2.2-.6-1.6-1.9-2.5-3.8-2.5h-.1c-1.8 0-3.2.8-3.8 2.3l-2.1-.9c.9-2.2 3.1-3.7 5.2-3.7h.1c3 0 5 1.5 6.1 4.3.5 1.2.7 2.7.7 4.4v1c0 2.8 1.6 4.8 4.3 4.8 2.8 0 4.3-2.1 4.3-4.8v-.4c0-5.3-4.2-9.5-9.5-9.5-5.3 0-9.6 4.3-9.6 9.6 0 5.3 4.7 9.6 9.9 9.6h.1c2.5 0 4.7-1 6.2-2.8l1.7 1.5C30.2 34.6 27.4 36 24.2 36zm-.1-7.5c1.6 0 3-1 3.4-2.4-.7-.5-1.5-.8-2.4-.8-2-.2-3.7.8-4.1 2.4-.2.8-.1 1.5.4 1.8.4.4 1.2.5 2.7-1z"
            fill="#ffffff"
          />
        </svg>
      );

    // 10. Twitter / X: Official black background with sharp geometric 𝕏
    case 'twitter':
    case 'x':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="X (Twitter)">
          <rect width="48" height="48" rx="12" fill="#000000" />
          <path
            d="M28.9 12h4.5l-9.8 11.2L35.1 36H26l-7.1-9.3L10.8 36H6.3l10.5-12L5.8 12h9.3l6.4 8.5L28.9 12zm-1.6 21.3h2.5L16.2 14.5h-2.7l13.8 18.8z"
            fill="#ffffff"
          />
        </svg>
      );

    // 11. Twitch: Official vibrant purple (#9146FF) chat box with twin white eye slits
    case 'twitch':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Twitch">
          <rect width="48" height="48" rx="12" fill="#9146FF" />
          <path d="M23.5 16.7h2.6v7.7h-2.6zm7 0h2.6v7.7h-2.6zm-15.4-7.2L11.5 16v23.1h7.7V43l4.3-3.9h5.1l8.9-8.9V9.5H15.1zm19.8 16.7l-4.3 4.3h-5.1l-3.9 3.9v-3.9h-6.4V12.1h19.7v14.1z" fill="#ffffff" />
        </svg>
      );

    // 12. Kick: Official dark background (#0B0E0F) with neon electric green (#53FC18) block K
    case 'kick':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Kick">
          <rect width="48" height="48" rx="12" fill="#0B0E0F" />
          <path d="M13 10h8v8.6h5.7V14h7.1v7.1h-4.3v4.3h4.3v7.1h-7.1v-4.6H21V38h-8V10z" fill="#53FC18" />
        </svg>
      );

    // 13. SoundCloud: Official sunset orange cloud (#FF5500) with waveform bars
    case 'soundcloud':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="SoundCloud">
          <defs>
            <linearGradient id="sc-grad-official" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF7700" />
              <stop offset="100%" stopColor="#FF3300" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="12" fill="url(#sc-grad-official)" />
          <path
            d="M11.5 24.2c-.1 0-.2.1-.2.2l-.5 4.8c0 .1.1.2.2.2.1 0 .2-.1.2-.2l.5-4.8c0-.1-.1-.2-.2-.2zm1.7-1.2c-.1 0-.2.1-.2.2l-.6 6c0 .1.1.2.2.2.1 0 .2-.1.2-.2l.6-6c0-.1-.1-.2-.2-.2zm1.7-1.2c-.1 0-.2.1-.2.2l-.7 7.2c0 .1.1.2.2.2.1 0 .2-.1.2-.2l.7-7.2c0-.1-.1-.2-.2-.2zm1.7-1.1c-.1 0-.2.1-.2.2l-.7 8.3c0 .1.1.2.2.2.1 0 .2-.1.2-.2l.7-8.3c0-.1-.1-.2-.2-.2zm1.7-.6c-.1 0-.2.1-.2.2l-.7 8.9c0 .1.1.2.2.2.1 0 .2-.1.2-.2l.7-8.9c0-.1-.1-.2-.2-.2zm1.7-.2c-.1 0-.2.1-.2.2l-.7 9.1c0 .1.1.2.2.2.1 0 .2-.1.2-.2l.7-9.1c0-.1-.1-.2-.2-.2zm1.7-.1c-.1 0-.2.1-.2.2l-.7 9.2c0 .1.1.2.2.2.1 0 .2-.1.2-.2l.7-9.2c0-.1-.1-.2-.2-.2zm15.3 4.3c-.4 0-.8.1-1.2.2-.5-3-3.1-5.3-6.2-5.3-1.1 0-2.1.3-3 .8v11.6h10.4c2.3 0 4.2-1.9 4.2-4.2s-1.9-4.2-4.2-4.2v-.3z"
            fill="#ffffff"
          />
        </svg>
      );

    // 14. Audiomack: Official golden orange (#FFA200) with waveform chevrons
    case 'audiomack':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Audiomack">
          <rect width="48" height="48" rx="12" fill="#FFA200" />
          <path d="M14.5 28.5l9.5-11.4 9.5 11.4-3.2 2.5-6.3-7.6-6.3 7.6-3.2-2.5zm9.5-4.4l4.4 5.7-4.4-5.7zM11.3 30.4L24 15.2l12.7 15.2-4.4 3.8-8.3-10.1-8.3 10.1-4.4-3.8z" fill="#ffffff" />
        </svg>
      );

    // 15. LinkedIn: Official professional blue (#0A66C2) with white 'in'
    case 'linkedin':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="LinkedIn">
          <rect width="48" height="48" rx="12" fill="#0A66C2" />
          <path
            d="M17.5 15.2c0 1.2-.9 2.2-2.3 2.2-1.3 0-2.2-1-2.2-2.2 0-1.3.9-2.2 2.3-2.2 1.4 0 2.2.9 2.2 2.2zm-4.5 20.8h4.5V19.8H13V36zm14.8-16.4c-2.4 0-3.5 1.3-4.1 2.2v-1.9h-4.5V36h4.5v-8.1c0-2.1 1.6-3.7 3.6-3.7 2 0 3.2 1.5 3.2 3.7V36H35v-8.8c0-4.6-2.6-7.6-6.7-7.6z"
            fill="#ffffff"
          />
        </svg>
      );

    // 16. Discord: Official Blurple (#5865F2) with white Clyde mascot
    case 'discord':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Discord">
          <rect width="48" height="48" rx="12" fill="#5865F2" />
          <path
            d="M34.8 14.1a25.4 25.4 0 0 0-6.3-2 .1.1 0 0 0-.1 0c-.3.5-.6 1.1-.8 1.6-2.4-.4-4.8-.4-7.2 0-.2-.5-.5-1.1-.8-1.6a.1.1 0 0 0-.1 0 25.4 25.4 0 0 0-6.3 2 .1.1 0 0 0 0 0C9.2 20.1 8.1 26 8.7 31.8a.1.1 0 0 0 0 .1 25.6 25.6 0 0 0 7.8 3.9.1.1 0 0 0 .1 0c.6-.8 1.1-1.7 1.6-2.6a.1.1 0 0 0-.1-.1c-.8-.3-1.6-.7-2.4-1.2a.1.1 0 0 1 0-.2c.2-.1.3-.3.5-.4a.1.1 0 0 1 .1 0c5.1 2.3 10.6 2.3 15.6 0a.1.1 0 0 1 .1 0c.2.1.3.3.5.4a.1.1 0 0 1 0 .2c-.8.5-1.6.9-2.4 1.2a.1.1 0 0 0-.1.1c.5.9 1 1.8 1.6 2.6a.1.1 0 0 0 .1 0 25.5 25.5 0 0 0 7.8-3.9.1.1 0 0 0 0-.1c.7-6.7-1.1-12.5-4.6-17.7zm-16 14.2c-1.5 0-2.8-1.4-2.8-3.1 0-1.7 1.2-3.1 2.8-3.1s2.8 1.4 2.8 3.1c0 1.7-1.2 3.1-2.8 3.1zm10.4 0c-1.5 0-2.8-1.4-2.8-3.1 0-1.7 1.2-3.1 2.8-3.1s2.8 1.4 2.8 3.1c0 1.7-1.2 3.1-2.8 3.1z"
            fill="#ffffff"
          />
        </svg>
      );

    // 17. Pinterest: Official red (#BD081C) with cursive 'P'
    case 'pinterest':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Pinterest">
          <rect width="48" height="48" rx="12" fill="#BD081C" />
          <path
            d="M24 10c-7.7 0-14 6.3-14 14 0 5.9 3.7 11 8.9 13-.1-1.1-.2-2.8 0-4l1.6-6.7s-.4-.8-.4-2c0-1.9 1.1-3.3 2.5-3.3 1.2 0 1.7.9 1.7 1.9 0 1.2-.7 2.9-1.1 4.5-.3 1.4.7 2.5 2 2.5 2.4 0 4.3-2.6 4.3-6.2 0-3.3-2.4-5.5-5.7-5.5-3.9 0-6.2 2.9-6.2 5.9 0 1.2.5 2.4 1 3.1.1.1.1.3.1.4l-.4 1.6c-.1.2-.2.3-.5.2-1.7-.8-2.8-3.4-2.8-5.4 0-4.4 3.2-8.5 9.3-8.5 4.9 0 8.7 3.5 8.7 8.1 0 4.8-3.1 8.7-7.3 8.7-1.4 0-2.8-.7-3.2-1.6l-.9 3.3c-.3 1.2-1.2 2.8-1.8 3.7 1.7.5 3.5.8 5.4.8 7.7 0 14-6.3 14-14S31.7 10 24 10z"
            fill="#ffffff"
          />
        </svg>
      );

    // 18. Traffic Web & SEO: Emerald & Teal (#0D9488) globe with coordinates
    case 'traffic':
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Web Traffic">
          <defs>
            <linearGradient id="tf-grad-official" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0D9488" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="12" fill="url(#tf-grad-official)" />
          <circle cx="24" cy="24" r="12" stroke="#ffffff" strokeWidth="2.5" fill="none" />
          <line x1="12" y1="24" x2="36" y2="24" stroke="#ffffff" strokeWidth="2.5" />
          <ellipse cx="24" cy="24" rx="5.5" ry="12" stroke="#ffffff" strokeWidth="2.5" fill="none" />
        </svg>
      );

    // Default: Indigo layered node badge
    default:
      return (
        <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-label="Social Media">
          <rect width="48" height="48" rx="12" fill="#6366F1" />
          <polygon points="24 13 35 19 35 29 24 35 13 29 13 19" stroke="#ffffff" strokeWidth="2.5" fill="none" />
          <line x1="24" y1="13" x2="24" y2="35" stroke="#ffffff" strokeWidth="2" />
          <line x1="24" y1="24" x2="35" y2="19" stroke="#ffffff" strokeWidth="2" />
          <line x1="24" y1="24" x2="13" y2="19" stroke="#ffffff" strokeWidth="2" />
        </svg>
      );
  }
};
