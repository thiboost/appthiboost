/**
 * Firebase Cloud Functions: Automated Deposit Email Notification Trigger
 * Triggers on new / updated deposit transactions in Firestore
 */
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const nodemailer = require('nodemailer');

// Initialize Nodemailer with environment configuration
const mailTransporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Cloud Function Trigger: Send confirmation email upon successful deposit
 */
exports.sendDepositConfirmationEmail = onDocumentWritten('transactions/{transactionId}', async (event) => {
  const beforeData = event.data?.before?.data();
  const afterData = event.data?.after?.data();

  // Only trigger when transaction status becomes 'Completed' and is a Deposit
  if (!afterData) return null;
  const isNowCompleted = afterData.status === 'Completed' && (beforeData?.status !== 'Completed' || !beforeData);
  const isDeposit = afterData.type === 'Deposit' || afterData.type === 'Bonus' || (afterData.amountUSD && afterData.amountUSD > 0);

  if (!isNowCompleted || !isDeposit) {
    return null;
  }

  // Prevent sending duplicate emails
  if (afterData.emailConfirmationSent) {
    console.log(`[Cloud Function] Email already sent for transaction ${event.params.transactionId}`);
    return null;
  }

  const recipientEmail = afterData.userEmail || afterData.email || 'client@thiboost.com';
  const amountUSD = afterData.amountUSD || 0;
  const invoiceNumber = afterData.invoiceNumber || `INV-${event.params.transactionId.substring(0, 8)}`;
  const paymentMethod = afterData.method || 'Mobile Money / Carte Bancaire';

  const mailOptions = {
    from: process.env.SMTP_FROM || 'ThiBoost Notifications <no-reply@thiboost.com>',
    to: recipientEmail,
    subject: `✅ Reçu de Rechargement ThiBoost : +$${amountUSD.toFixed(2)} USD validés (Facture ${invoiceNumber})`,
    html: `
      <div style="font-family: Arial, sans-serif; background-color: #0F172A; color: #F8FAFC; padding: 24px; border-radius: 12px;">
        <h2 style="color: #4F46E5; margin-top: 0;">⚡ ThiBoost Africa - Reçu Officiel</h2>
        <p>Bonjour,</p>
        <p>Votre rechargement de <strong>+$${amountUSD.toFixed(2)} USD</strong> par <strong>${paymentMethod}</strong> a été validé avec succès.</p>
        <div style="background-color: #1E293B; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Référence :</strong> ${invoiceNumber}</p>
          <p style="margin: 4px 0;"><strong>Transaction ID :</strong> ${event.params.transactionId}</p>
          <p style="margin: 4px 0;"><strong>Statut :</strong> <span style="color: #10B981; font-weight: bold;">Validé et Crédité</span></p>
        </div>
        <p>Votre solde est prêt pour passer vos commandes SMM instantanées.</p>
        <p style="font-size: 12px; color: #94A3B8;">L'équipe ThiBoost — Support 24/7</p>
      </div>
    `,
  };

  try {
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      await mailTransporter.sendMail(mailOptions);
      console.log(`[Cloud Function] Successfully sent deposit confirmation email to ${recipientEmail}`);
    } else {
      console.log(`[Cloud Function] [SIMULATION] Confirmation email prepared for ${recipientEmail}`);
    }

    // Mark as sent in Firestore document
    await event.data.after.ref.update({
      emailConfirmationSent: true,
      emailSentAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Cloud Function] Error sending deposit email:', error);
  }

  return null;
});
