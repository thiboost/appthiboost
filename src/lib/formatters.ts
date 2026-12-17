import { Currency } from '../types';
import { CURRENCIES } from '../data/servicesData';

export function formatCurrency(
  amountUSD: number,
  currency: Currency = 'USD',
  decimals = 2
): string {
  const cfg = CURRENCIES[currency] || CURRENCIES.USD;
  const converted = amountUSD * cfg.rateFromUSD;

  if (currency === 'XOF' || currency === 'XAF') {
    return `${Math.round(converted).toLocaleString('fr-FR')} FCFA`;
  }

  if (currency === 'CDF') {
    return `${Math.round(converted).toLocaleString('fr-FR')} FC`;
  }

  if (currency === 'NGN') {
    return `₦${Math.round(converted).toLocaleString('en-US')}`;
  }

  if (currency === 'KES') {
    return `KSh ${Math.round(converted).toLocaleString('en-US')}`;
  }

  if (currency === 'JPY') {
    return `¥${Math.round(converted).toLocaleString('ja-JP')}`;
  }

  if (currency === 'BDT') {
    return `৳${converted.toLocaleString('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    })}`;
  }

  if (currency === 'EUR') {
    return `${converted.toLocaleString('fr-FR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })} €`;
  }

  if (currency === 'CHF' || currency === 'MAD' || currency === 'AED') {
    return `${converted.toLocaleString('fr-FR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })} ${cfg.symbol}`;
  }

  if (currency === 'GBP') {
    return `£${converted.toLocaleString('en-GB', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  }

  if (
    currency === 'CAD' ||
    currency === 'GHS' ||
    currency === 'ZAR' ||
    currency === 'BRL' ||
    currency === 'INR' ||
    currency === 'CNY'
  ) {
    return `${cfg.symbol}${converted.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  }

  // Default USD
  return `$${converted.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatCompactNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return num.toString();
}

export function formatDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}
