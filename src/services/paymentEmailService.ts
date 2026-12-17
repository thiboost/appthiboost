import { getAccessToken, isGmailConnected, sendGmailMessage } from './gmailService';
import { authFetch } from '../lib/authSession';

export interface PaymentReceiptParams {
  toEmail: string;
  recipientName?: string;
  amountUSD: number;
  amountLocal?: number;
  currency?: string;
  paymentMethod: string;
  transactionId: string;
  invoiceNumber?: string;
  newBalanceUSD?: number;
  bonusAmountUSD?: number;
  promoCode?: string;
  status?: 'Completed' | 'Pending';
  date?: string;
}

export interface PaymentEmailResult {
  success: boolean;
  mode: 'gmail-api' | 'smtp' | 'client-gmail' | 'simulated';
  message: string;
  sentTo: string;
  timestamp: string;
  messageId?: string;
}

/**
 * Dispatch payment notification directly to user's email box
 */
export async function dispatchPaymentReceipt(params: PaymentReceiptParams): Promise<PaymentEmailResult> {
  const timestamp = new Date().toISOString();
  const invoiceNumber = params.invoiceNumber || `INV-${Date.now().toString(36).toUpperCase()}`;
  const targetEmail = params.toEmail.trim();

  if (!targetEmail) {
    return {
      success: false,
      mode: 'simulated',
      message: 'Adresse email manquante.',
      sentTo: '',
      timestamp,
    };
  }

  // Check if Google OAuth token is available in current session
  const googleToken = await getAccessToken();

  try {
    const res = await authFetch('/api/email/send-deposit-confirmation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(googleToken ? { 'x-google-access-token': googleToken } : {}),
      },
      body: JSON.stringify({
        toEmail: targetEmail,
        recipientName: params.recipientName,
        amountUSD: params.amountUSD,
        amountLocal: params.amountLocal,
        currency: params.currency || 'XAF',
        paymentMethod: params.paymentMethod,
        transactionId: params.transactionId,
        invoiceNumber,
        newBalanceUSD: params.newBalanceUSD,
        bonusAmountUSD: params.bonusAmountUSD,
        promoCode: params.promoCode,
        status: params.status || 'Completed',
        googleAccessToken: googleToken || undefined,
      }),
    });

    const data = await res.json();
    if (res.ok && data.success && data.result?.mode && data.result.mode !== 'simulated') {
      return {
        success: true,
        mode: data.result.mode,
        message: data.message || `Reçu envoyé avec succès à ${targetEmail}`,
        sentTo: targetEmail,
        timestamp,
        messageId: data.result.messageId,
      };
    }

    // Client-side fallback if backend was simulated but user has active Gmail OAuth
    if (isGmailConnected()) {
      try {
        const isPending = params.status === 'Pending';
        const subject = isPending
          ? `⏳ Reçu Dépôt ThiBoost : $${params.amountUSD.toFixed(2)} USD (Réf: ${invoiceNumber})`
          : `✅ Confirmation de Dépôt ThiBoost : +$${params.amountUSD.toFixed(2)} USD crédités (Réf: ${invoiceNumber})`;

        const clientSend = await sendGmailMessage({
          to: targetEmail,
          subject,
          isHtml: true,
          body: `
            <div style="font-family: sans-serif; background-color: #0F172A; color: #F8FAFC; padding: 24px; border-radius: 12px; max-width: 500px; margin: 0 auto;">
              <h2 style="color: #6366F1; margin-top: 0;">⚡ THIBOOST AFRICA</h2>
              <p>Bonjour <strong>${params.recipientName || 'Client'}</strong>,</p>
              <p>${isPending ? 'Votre demande de paiement a bien été transmise et est en cours de traitement.' : 'Votre dépôt a été crédité avec succès sur votre compte ThiBoost.'}</p>
              <div style="background: #1E293B; border-radius: 8px; padding: 16px; margin: 16px 0;">
                <div style="font-size: 12px; color: #94A3B8;">MONTANT</div>
                <div style="font-size: 28px; font-weight: bold; color: ${isPending ? '#FBBF24' : '#10B981'};">+$${params.amountUSD.toFixed(2)} USD</div>
                <div style="font-size: 13px; color: #CBD5E1; margin-top: 4px;">Réf: ${invoiceNumber} | Transaction: ${params.transactionId}</div>
              </div>
              <p style="font-size: 12px; color: #64748B;">Reçu automatique généré par ThiBoost.</p>
            </div>
          `,
        });

        return {
          success: true,
          mode: 'client-gmail',
          message: `E-mail envoyé directement via votre compte Gmail à ${targetEmail} !`,
          sentTo: targetEmail,
          timestamp,
          messageId: clientSend.id,
        };
      } catch (clientErr: any) {
        console.warn('Client Gmail direct dispatch attempt:', clientErr.message);
      }
    }

    return {
      success: data.success ?? true,
      mode: (data.result?.mode as any) || 'simulated',
      message: data.message || `Reçu préparé pour ${targetEmail}`,
      sentTo: targetEmail,
      timestamp,
      messageId: data.result?.messageId,
    };
  } catch (err: any) {
    return {
      success: false,
      mode: 'simulated',
      message: `Erreur d'expédition: ${err.message}`,
      sentTo: targetEmail,
      timestamp,
    };
  }
}

/**
 * Fetch current email SMTP config
 */
export async function getEmailConfig(adminHeaders?: Record<string, string>) {
  const res = await authFetch('/api/email/config', {
    headers: adminHeaders || {},
  });
  return await res.json();
}

/**
 * Update runtime SMTP credentials
 */
export async function updateEmailConfig(
  config: {
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    pass?: string;
    from?: string;
  },
  adminHeaders?: Record<string, string>
) {
  const res = await authFetch('/api/email/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(adminHeaders || {}) },
    body: JSON.stringify(config),
  });
  return await res.json();
}

/**
 * Send test payment receipt
 */
export async function sendTestEmail(
  toEmail: string,
  amountUSD: number = 25,
  adminHeaders?: Record<string, string>
) {
  const googleToken = await getAccessToken();
  const res = await authFetch('/api/email/test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(adminHeaders || {}),
      ...(googleToken ? { 'x-google-access-token': googleToken } : {}),
    },
    body: JSON.stringify({
      toEmail,
      amountUSD,
      googleAccessToken: googleToken || undefined,
    }),
  });
  return await res.json();
}
