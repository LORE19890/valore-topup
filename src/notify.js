'use strict';
// Optional message delivery. Both functions are honest no-ops that return
// false when the service is not configured, so the app keeps working
// without any email/SMS provider connected.
//
// Email:  RESEND_API_KEY (+ optional MAIL_FROM, RESEND_API_URL for testing)
// SMS:    TERMII_API_KEY + TERMII_SENDER_ID

async function sendEmail(to, subject, text) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) return false;
  const url = process.env.RESEND_API_URL || 'https://api.resend.com/emails';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'Valore Top Up <onboarding@resend.dev>',
        to: [to],
        subject,
        text,
      }),
    });
    if (!res.ok) {
      console.error('[notify] email service returned HTTP ' + res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[notify] email failed:', err && err.message);
    return false;
  }
}

async function sendSms(phone, text) {
  const key = process.env.TERMII_API_KEY;
  const from = process.env.TERMII_SENDER_ID;
  if (!key || !from || !phone) return false;
  try {
    const res = await fetch('https://api.ng.termii.com/api/sms/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        to: phone,
        from,
        sms: text,
        type: 'plain',
        channel: process.env.TERMII_CHANNEL || 'generic',
        api_key: key,
      }),
    });
    if (!res.ok) {
      console.error('[notify] SMS service returned HTTP ' + res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[notify] SMS failed:', err && err.message);
    return false;
  }
}

function emailServiceReady() {
  return !!process.env.RESEND_API_KEY;
}

function smsServiceReady() {
  return !!(process.env.TERMII_API_KEY && process.env.TERMII_SENDER_ID);
}

module.exports = { sendEmail, sendSms, emailServiceReady, smsServiceReady };
