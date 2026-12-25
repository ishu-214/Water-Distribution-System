const nodemailer = require('nodemailer');

const recentEmailKeys = new Map();
const DEDUP_WINDOW_MS = 5 * 60 * 1000;

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendEmailNotification({ to, subject, text, dedupKey }) {
  if (!to || !isSmtpConfigured()) {
    return { sent: false, reason: 'SMTP not configured' };
  }

  if (dedupKey) {
    const prev = recentEmailKeys.get(dedupKey);
    if (prev && Date.now() - prev < DEDUP_WINDOW_MS) {
      return { sent: false, reason: 'Duplicate suppressed' };
    }
    recentEmailKeys.set(dedupKey, Date.now());
  }

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `[LEAKVISION ML] ${subject}`,
      text,
    });
    return { sent: true };
  } catch (err) {
    console.warn('[EmailService] Delivery skipped/failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendEmailNotification, isSmtpConfigured };
