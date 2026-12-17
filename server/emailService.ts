import nodemailer from 'nodemailer';

export interface DepositEmailData {
  toEmail: string;
  recipientName?: string;
  amountUSD: number;
  amountLocal?: number;
  currency?: string;
  paymentMethod: string;
  transactionId: string;
  invoiceNumber: string;
  newBalanceUSD: number;
  bonusAmountUSD?: number;
  promoCode?: string;
  vipRechargesCount?: number;
  isVIP?: boolean;
  date?: string;
  status?: 'Completed' | 'Pending';
  googleAccessToken?: string;
}

export interface EmailSendResult {
  success: boolean;
  mode: 'gmail-api' | 'smtp' | 'simulated' | 'preview';
  messageId?: string;
  previewUrl?: string;
  error?: string;
  sentTo: string;
  timestamp: string;
}

// Runtime SMTP config cache
let runtimeSmtp = {
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true' || parseInt(process.env.SMTP_PORT || '587', 10) === 465,
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || '',
  from: process.env.SMTP_FROM || 'ThiBoost Notifications <no-reply@thiboost.online>',
};

// Lazy create transporter to avoid blocking startup
let transporter: nodemailer.Transporter | null = null;

export function updateSmtpConfig(config: Partial<typeof runtimeSmtp>): void {
  runtimeSmtp = { ...runtimeSmtp, ...config };
  transporter = null; // reset to re-initialize with new credentials
  console.log('[Email Service] Updated runtime SMTP configuration for:', runtimeSmtp.user || '(no user)');
}

export function getSmtpConfig(): { host: string; port: number; secure: boolean; user: string; hasPass: boolean; from: string } {
  return {
    host: runtimeSmtp.host,
    port: runtimeSmtp.port,
    secure: runtimeSmtp.secure,
    user: runtimeSmtp.user,
    hasPass: Boolean(runtimeSmtp.pass),
    from: runtimeSmtp.from,
  };
}

function getMailTransporter(): nodemailer.Transporter | null {
  const { host, port, secure, user, pass } = runtimeSmtp;

  if (!user || !pass) {
    return null; // Requires user/pass for live SMTP
  }

  if (!transporter) {
    try {
      transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: {
          user,
          pass,
        },
        tls: {
          rejectUnauthorized: false,
        },
      });
    } catch (err) {
      console.warn('[Email Service] Error initializing SMTP transporter:', err);
      return null;
    }
  }

  return transporter;
}

/**
 * Generate a luxury, responsive HTML receipt email for deposit confirmation
 */
export function generateDepositConfirmationEmailHtml(data: DepositEmailData): string {
  const name = data.recipientName || 'Cher Client';
  const dateFormatted = data.date ? new Date(data.date).toLocaleString('fr-FR', {
    dateStyle: 'full',
    timeStyle: 'short',
  }) : new Date().toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' });

  const isPending = data.status === 'Pending';
  const amountFCFA = data.amountLocal ? `${data.amountLocal.toLocaleString('fr-FR')} ${data.currency || 'FCFA'}` : `${Math.round(data.amountUSD * 600).toLocaleString('fr-FR')} FCFA`;
  const appUrl = process.env.APP_URL || 'https://thiboost.online';

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Confirmation de Dépôt - ThiBoost</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #0F172A;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #E2E8F0;
      -webkit-font-smoothing: antialiased;
    }
    .wrapper {
      width: 100%;
      background-color: #0F172A;
      padding: 30px 15px;
      box-sizing: border-box;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      background-color: #1E293B;
      border-radius: 20px;
      border: 1px solid #334155;
      overflow: hidden;
      box-shadow: 0 20px 40px rgba(0,0,0,0.5);
    }
    .header {
      background: linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%);
      padding: 35px 30px;
      text-align: center;
      color: #FFFFFF;
    }
    .header-logo {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 26px;
      font-weight: 900;
      letter-spacing: -0.5px;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    .badge-success {
      display: inline-block;
      background-color: rgba(16, 185, 129, 0.2);
      border: 1px solid #10B981;
      color: #34D399;
      font-weight: 800;
      font-size: 12px;
      padding: 6px 14px;
      border-radius: 9999px;
      letter-spacing: 0.5px;
      margin-top: 10px;
    }
    .badge-pending {
      display: inline-block;
      background-color: rgba(245, 158, 11, 0.2);
      border: 1px solid #F59E0B;
      color: #FBBF24;
      font-weight: 800;
      font-size: 12px;
      padding: 6px 14px;
      border-radius: 9999px;
      letter-spacing: 0.5px;
      margin-top: 10px;
    }
    .content {
      padding: 32px 30px;
    }
    .hero-amount {
      text-align: center;
      background-color: #0F172A;
      border: 1px solid #334155;
      border-radius: 16px;
      padding: 24px;
      margin: 20px 0 28px 0;
    }
    .hero-amount .label {
      font-size: 12px;
      color: #94A3B8;
      text-transform: uppercase;
      font-weight: 700;
      letter-spacing: 1px;
    }
    .hero-amount .value {
      font-size: 36px;
      font-weight: 900;
      color: ${isPending ? '#FBBF24' : '#10B981'};
      margin: 6px 0;
    }
    .hero-amount .subvalue {
      font-size: 14px;
      color: #CBD5E1;
      font-weight: 600;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
    }
    .details-table td {
      padding: 12px 0;
      border-bottom: 1px solid #334155;
      font-size: 14px;
    }
    .details-table td.label {
      color: #94A3B8;
      font-weight: 500;
      width: 45%;
    }
    .details-table td.val {
      color: #F8FAFC;
      font-weight: 700;
      text-align: right;
    }
    .vip-card {
      background: linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.05) 100%);
      border: 1px solid rgba(245, 158, 11, 0.4);
      border-radius: 14px;
      padding: 16px 20px;
      margin-bottom: 24px;
    }
    .vip-card h4 {
      margin: 0 0 6px 0;
      color: #FBBF24;
      font-size: 15px;
      font-weight: 800;
    }
    .vip-card p {
      margin: 0;
      font-size: 13px;
      color: #FDE68A;
      line-height: 1.5;
    }
    .btn-cta {
      display: block;
      width: 100%;
      box-sizing: border-box;
      background: linear-gradient(135deg, #4F46E5 0%, #6366F1 100%);
      color: #FFFFFF !important;
      text-decoration: none;
      text-align: center;
      font-weight: 800;
      font-size: 16px;
      padding: 16px 24px;
      border-radius: 14px;
      box-shadow: 0 10px 25px rgba(79, 70, 229, 0.4);
      margin: 28px 0 16px 0;
    }
    .footer {
      background-color: #0F172A;
      padding: 24px 30px;
      text-align: center;
      border-top: 1px solid #334155;
      font-size: 12px;
      color: #64748B;
      line-height: 1.6;
    }
    .footer a {
      color: #818CF8;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <!-- Header -->
      <div class="header">
        <div class="header-logo">
          ⚡ THIBOOST AFRICA
        </div>
        <div style="font-size: 14px; opacity: 0.9;">Reçu Officiel de Rechargement</div>
        <div>
          ${isPending 
            ? '<span class="badge-pending">⏳ PAIEMENT ENREGISTRÉ (EN COURS DE VALIDATION)</span>'
            : '<span class="badge-success">✓ PAIEMENT REÇU ET VALIDÉ</span>'
          }
        </div>
      </div>

      <!-- Main Content -->
      <div class="content">
        <p style="font-size: 16px; color: #F1F5F9; margin-top: 0;">
          Bonjour <strong>${name}</strong>,
        </p>
        <p style="font-size: 14px; color: #94A3B8; line-height: 1.6;">
          ${isPending
            ? "Votre demande de paiement a bien été transmise à notre équipe. Dès la validation automatique de l'opérateur (2 à 5 minutes), votre solde sera crédité."
            : "Nous vous confirmons la bonne réception de votre paiement. Votre solde portefeuille <strong>ThiBoost</strong> a été rechargé avec succès et est immédiatement disponible pour vos commandes."
          }
        </p>

        <!-- Amount Box -->
        <div class="hero-amount">
          <div class="label">${isPending ? 'Montant En Attente de Crédit' : 'Montant Crédité sur votre Solde'}</div>
          <div class="value">+$${data.amountUSD.toFixed(2)} USD</div>
          <div class="subvalue">Équivalent : ${amountFCFA}</div>
        </div>

        <!-- Details Table -->
        <table class="details-table">
          <tr>
            <td class="label">Numéro de Transaction</td>
            <td class="val" style="font-family: monospace;">${data.transactionId}</td>
          </tr>
          <tr>
            <td class="label">Référence Facture</td>
            <td class="val" style="font-family: monospace;">${data.invoiceNumber}</td>
          </tr>
          <tr>
            <td class="label">Méthode de Paiement</td>
            <td class="val">${data.paymentMethod}</td>
          </tr>
          <tr>
            <td class="label">Statut</td>
            <td class="val" style="color: ${isPending ? '#FBBF24' : '#34D399'};">
              ${isPending ? '⏳ En cours de validation' : '✓ Validé & Crédité'}
            </td>
          </tr>
          <tr>
            <td class="label">Date & Heure</td>
            <td class="val">${dateFormatted}</td>
          </tr>
          ${data.bonusAmountUSD && data.bonusAmountUSD > 0 ? `
          <tr>
            <td class="label">Bonus Promo Appliqué</td>
            <td class="val" style="color: #34D399;">+$${data.bonusAmountUSD.toFixed(2)} USD (${data.promoCode || 'Code Promo'})</td>
          </tr>
          ` : ''}
          ${data.newBalanceUSD !== undefined ? `
          <tr>
            <td class="label" style="color: #E2E8F0; font-weight: 700;">Nouveau Solde Total</td>
            <td class="val" style="color: #34D399; font-size: 16px;">$${data.newBalanceUSD.toFixed(2)} USD</td>
          </tr>
          ` : ''}
        </table>

        <!-- VIP Status Section -->
        <div class="vip-card">
          <h4>👑 Programme Fidélité & Statut VIP</h4>
          <p>
            ${data.isVIP ? `
              🎉 <strong>Félicitations ! Vous êtes Membre VIP Actif.</strong> Vous bénéficiez de <strong>-25% de réduction automatique</strong> sur l'intégralité du catalogue SMM !
            ` : `
              Vous avez cumulé <strong>${data.vipRechargesCount || 1} recharge(s)</strong> sur les 60 derniers jours. Dès 11 recharges, débloquez automatiquement <strong>-25% de remise permanente</strong> !
            `}
          </p>
        </div>

        <!-- CTA Button -->
        <a href="${appUrl}" class="btn-cta" target="_blank">
          🚀 Accéder à mon Espace & Commander
        </a>

        <p style="font-size: 12px; color: #64748B; text-align: center; margin-top: 16px;">
          Des questions sur ce versement ? Notre équipe d'assistance WhatsApp et ticket est disponible 24/7.
        </p>
      </div>

      <!-- Footer -->
      <div class="footer">
        <p style="margin: 0 0 8px 0;">
          <strong>ThiBoost Global SMM Platform</strong> — Automatisation Social Media n°1
        </p>
        <p style="margin: 0;">
          Ceci est un e-mail automatique de notification de reçu. Conservez cet e-mail à titre de justificatif.<br>
          Assistance WhatsApp : <a href="https://wa.me/237681356639">+237 681 356 639</a> | Email : <a href="mailto:support@thiboost.online">support@thiboost.online</a>
        </p>
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Helper to encode RFC 2822 email for Gmail API
 */
function buildRfc2822Base64(to: string, from: string, subject: string, html: string, text: string): string {
  const boundary = `__ThiBoost_Mime_${Date.now()}__`;
  const subjectEncoded = `=?utf-8?B?${Buffer.from(subject, 'utf-8').toString('base64')}?=`;

  const headers = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subjectEncoded}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    text,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    html,
    '',
    `--${boundary}--`,
  ].join('\r\n');

  const fullMessage = `${headers.join('\r\n')}\r\n\r\n${body}`;
  return Buffer.from(fullMessage, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Dispatch confirmation email to user after deposit
 */
export async function sendDepositConfirmationEmail(data: DepositEmailData): Promise<EmailSendResult> {
  const timestamp = new Date().toISOString();
  const htmlContent = generateDepositConfirmationEmailHtml(data);
  const fromAddress = runtimeSmtp.from || 'ThiBoost Notifications <no-reply@thiboost.online>';
  const isPending = data.status === 'Pending';
  const subject = isPending
    ? `⏳ Dépôt ThiBoost Reçu : $${data.amountUSD.toFixed(2)} USD (Réf: ${data.invoiceNumber})`
    : `✅ Confirmation de Dépôt ThiBoost : +$${data.amountUSD.toFixed(2)} USD crédités (Réf: ${data.invoiceNumber})`;

  const textContent = `Bonjour ${data.recipientName || 'Client'},\n\nVotre dépôt de $${data.amountUSD.toFixed(2)} USD (${data.paymentMethod}) ${isPending ? 'est en cours de validation' : 'a été validé avec succès'} sur ThiBoost.\nRéférence: ${data.invoiceNumber}\nNouveau solde: $${data.newBalanceUSD.toFixed(2)} USD.\n\nMerci de votre confiance,\nL'équipe ThiBoost Africa.`;

  console.log(`[Email Service] Dispatching deposit confirmation to: ${data.toEmail} | Amount: $${data.amountUSD} USD | Invoice: ${data.invoiceNumber} | Status: ${data.status || 'Completed'}`);

  // 1. DIRECT GMAIL REST API DISPATCH (Google Workspace OAuth Token)
  if (data.googleAccessToken) {
    try {
      const rawMessage = buildRfc2822Base64(data.toEmail, fromAddress, subject, htmlContent, textContent);
      const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${data.googleAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: rawMessage }),
      });

      if (gmailRes.ok) {
        const gmailData = await gmailRes.json();
        console.log(`[Email Service] Direct Gmail API message sent successfully to ${data.toEmail}. MessageID: ${gmailData.id}`);
        return {
          success: true,
          mode: 'gmail-api',
          messageId: gmailData.id,
          sentTo: data.toEmail,
          timestamp,
        };
      } else {
        const errText = await gmailRes.text();
        console.warn('[Email Service] Gmail API response error, checking SMTP fallback:', errText);
      }
    } catch (gErr: any) {
      console.warn('[Email Service] Gmail API dispatch attempt failed:', gErr.message);
    }
  }

  // 2. LIVE SMTP TRANSPORTER DISPATCH
  const transporter = getMailTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: fromAddress,
        to: data.toEmail,
        subject,
        html: htmlContent,
        text: textContent,
      });

      console.log(`[Email Service] Live SMTP email sent successfully to ${data.toEmail}. MessageID: ${info.messageId}`);
      return {
        success: true,
        mode: 'smtp',
        messageId: info.messageId,
        sentTo: data.toEmail,
        timestamp,
      };
    } catch (err: any) {
      console.error('[Email Service] SMTP Delivery failed:', err.message);
      return {
        success: false,
        mode: 'smtp',
        error: `SMTP Error: ${err.message}`,
        sentTo: data.toEmail,
        timestamp,
      };
    }
  }

  // 3. Fallback / Log
  console.log(`[Email Service] Notice: No active Google Gmail token or SMTP credentials configured yet. Simulated confirmation logged for ${data.toEmail}`);
  return {
    success: true,
    mode: 'simulated',
    messageId: `msg-sim-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    sentTo: data.toEmail,
    timestamp,
    error: 'Email simulé. Pour envoyer directement dans les boîtes de réception réelles, connectez votre compte Google ou renseignez un mot de passe d’application SMTP.',
  };
}
