/**
 * Email service — Nodemailer (Gmail SMTP) primary, SendGrid fallback.
 *
 * Required env vars for Gmail (easiest setup):
 *   GMAIL_USER=votre.email@gmail.com
 *   GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx   ← Gmail > Sécurité > Mots de passe d'application
 *
 * Optional SendGrid fallback:
 *   SENDGRID_API_KEY=SG.xxx
 *   SENDGRID_FROM_EMAIL=noreply@temporalatlas.com
 */

import nodemailer from 'nodemailer';

// ─── Transporter factory ────────────────────────────────────────────────────
let _transporter = null;

function getTransporter() {
  if (_transporter) return _transporter;

  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;

  if (gmailUser && gmailPass) {
    _transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: gmailUser, pass: gmailPass },
    });
    console.log(`[Email] Nodemailer/Gmail configuré: ${gmailUser}`);
    return _transporter;
  }

  // Fallback: Ethereal (test account — captures emails without sending, prints preview URL)
  console.warn('[Email] Aucune config Gmail trouvée — utilisation de Ethereal (emails de test).');
  console.warn('[Email] Ajoutez GMAIL_USER et GMAIL_APP_PASSWORD dans .env pour l\'envoi réel.');
  return null;
}

// ─── HTML template ──────────────────────────────────────────────────────────
function buildEmailHtml(username, verificationLink) {
  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0f172a;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:40px auto;">
    <tr>
      <td style="background:#1e293b;border-radius:16px;padding:40px;border:1px solid rgba(255,255,255,0.08);">

        <!-- Logo / title -->
        <p style="margin:0 0 24px;font-size:22px;font-weight:bold;color:#e2e8f0;">
          🌍 <span style="background:linear-gradient(90deg,#06b6d4,#a855f7);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">Temporal Atlas</span>
        </p>

        <!-- Greeting -->
        <p style="margin:0 0 16px;color:#94a3b8;font-size:15px;">
          Bonjour <strong style="color:#e2e8f0;">${username}</strong>,
        </p>
        <p style="margin:0 0 28px;color:#94a3b8;font-size:14px;line-height:1.6;">
          Vous avez demandé à accéder au <strong style="color:#e2e8f0;">Mode Classroom</strong> de Temporal Atlas avec votre adresse email académique marocaine.<br>
          Cliquez sur le bouton ci-dessous pour vérifier votre identité et activer votre accès.
        </p>

        <!-- CTA button -->
        <div style="text-align:center;margin:32px 0;">
          <a href="${verificationLink}"
             style="display:inline-block;padding:16px 48px;
                    background:linear-gradient(135deg,#06b6d4,#7c3aed);
                    color:#fff;font-size:15px;font-weight:bold;
                    text-decoration:none;border-radius:10px;
                    letter-spacing:0.5px;">
            ✓ Vérifier mon email académique
          </a>
        </div>

        <!-- Details -->
        <p style="margin:24px 0 0;color:#64748b;font-size:12px;line-height:1.7;">
          Ce lien est valable <strong>24 heures</strong>.<br>
          Si vous n'avez pas effectué cette demande, vous pouvez ignorer cet email en toute sécurité.
        </p>

        <hr style="border:none;border-top:1px solid rgba(255,255,255,0.06);margin:24px 0;">
        <p style="margin:0;color:#334155;font-size:11px;text-align:center;">
          © 2026 Temporal Atlas — Plateforme d'analyse historique
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ─── Main export ─────────────────────────────────────────────────────────────
export const sendVerificationEmail = async (toEmail, verificationLink, username) => {
  const fromName = process.env.EMAIL_FROM_NAME || 'Temporal Atlas';
  const fromAddress = process.env.GMAIL_USER || process.env.SENDGRID_FROM_EMAIL || 'noreply@temporalatlas.com';

  const mailOptions = {
    from: `"${fromName}" <${fromAddress}>`,
    to: toEmail,
    subject: '🎓 Vérification de votre accès Classroom — Temporal Atlas',
    html: buildEmailHtml(username, verificationLink),
  };

  // ── Try Nodemailer/Gmail ─────────────────────────────────────────
  const transporter = getTransporter();

  if (transporter) {
    try {
      const info = await transporter.sendMail(mailOptions);
      console.log(`[Email] Envoyé à ${toEmail} — messageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (err) {
      console.error('[Email] Erreur Nodemailer:', err.message);
      return { success: false, error: err.message };
    }
  }

  // ── Try SendGrid fallback ────────────────────────────────────────
  const sgKey = process.env.SENDGRID_API_KEY;
  if (sgKey) {
    try {
      const sgMail = (await import('@sendgrid/mail')).default;
      sgMail.setApiKey(sgKey);
      await sgMail.send({ ...mailOptions, from: { email: fromAddress, name: fromName } });
      console.log(`[Email/SendGrid] Envoyé à ${toEmail}`);
      return { success: true };
    } catch (err) {
      console.error('[Email/SendGrid] Erreur:', err.message);
      return { success: false, error: err.message };
    }
  }

  // ── Dev mode: Ethereal test account (auto-generated) ─────────────
  try {
    const testAccount = await nodemailer.createTestAccount();
    const testTransporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    const info = await testTransporter.sendMail(mailOptions);
    const previewUrl = nodemailer.getTestMessageUrl(info);
    console.log('');
    console.log('══════════════════════════════════════════════════════');
    console.log('  [DEV EMAIL] Email envoyé via Ethereal (aperçu uniquement)');
    console.log(`  Destinataire : ${toEmail}`);
    console.log(`  Aperçu       : ${previewUrl}`);
    console.log('══════════════════════════════════════════════════════');
    console.log('');
    return { success: true, messageId: info.messageId, previewUrl };
  } catch (etherealErr) {
    console.error('[Email] Tous les transports ont échoué:', etherealErr.message);
    return { success: false, error: 'No email transport configured' };
  }
};
