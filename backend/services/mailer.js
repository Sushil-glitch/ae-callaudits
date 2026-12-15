const nodemailer = require('nodemailer')

let transporter = null
let etheralTransporter = null

function getSmtpTransporter() {
  if (transporter) return transporter
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null
  }
  const port = Number(process.env.SMTP_PORT || 587)
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 5000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  })
  return transporter
}

async function getFallbackTransporter() {
  if (etheralTransporter) return etheralTransporter
  const account = await nodemailer.createTestAccount()
  etheralTransporter = nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 5000,
    auth: { user: account.user, pass: account.pass },
  })
  return etheralTransporter
}

async function sendViaHttpsProvider({ to, cc, subject, text, html, fromName, replyTo, smtpAddr }) {
  if (process.env.BREVO_API_KEY) {
    const toList = String(to).split(',').map(e => ({ email: e.trim() })).filter(x => x.email)
    const ccList = cc ? String(cc).split(',').map(e => ({ email: e.trim() })).filter(x => x.email) : undefined
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
      body: JSON.stringify({
        sender: { name: fromName ? `${fromName} (via AuditFlow)` : 'AuditFlow', email: smtpAddr },
        to: toList,
        ...(ccList?.length ? { cc: ccList } : {}),
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        subject,
        textContent: text,
        ...(html ? { htmlContent: html } : {}),
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.message || `Brevo HTTP ${res.status}`)
    return { sent: true, mode: 'smtp', provider: 'brevo', messageId: data.messageId }
  }

  if (process.env.MAIL_WEBHOOK_URL) {
    const res = await fetch(process.env.MAIL_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: process.env.MAIL_WEBHOOK_SECRET || undefined,
        to,
        cc,
        subject,
        text,
        html,
        fromName: fromName ? `${fromName} (via AuditFlow)` : 'AuditFlow',
        replyTo,
      }),
    })
    if (!res.ok) throw new Error(`Mail webhook HTTP ${res.status}`)
    return { sent: true, mode: 'smtp', provider: 'webhook' }
  }

  if (process.env.RESEND_API_KEY) {
    const fromHeader = process.env.RESEND_FROM || `${fromName ? `${fromName} (via AuditFlow)` : 'AuditFlow'} <${smtpAddr}>`
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      body: JSON.stringify({
        from: fromHeader,
        to: String(to).split(',').map(e => e.trim()).filter(Boolean),
        ...(cc ? { cc: String(cc).split(',').map(e => e.trim()).filter(Boolean) } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        text,
        ...(html ? { html } : {}),
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.message || `Resend HTTP ${res.status}`)
    return { sent: true, mode: 'smtp', provider: 'resend', messageId: data.id }
  }

  return null
}

async function sendMail({ to, cc, subject, text, html, fromName, replyTo }) {
  const smtpAddr = process.env.SMTP_USER || 'hr@auditflow.local'
  const from = fromName
    ? `${fromName} (via AuditFlow) <${smtpAddr}>`
    : (process.env.SMTP_FROM || `AuditFlow <${smtpAddr}>`)

  let httpsError = null
  try {
    const httpsRes = await sendViaHttpsProvider({ to, cc, subject, text, html, fromName, replyTo, smtpAddr })
    if (httpsRes) return httpsRes
  } catch (err) {
    httpsError = err.message
    console.warn('[Mailer] HTTPS mail provider failed:', err.message)
  }

  const primary = getSmtpTransporter()

  let smtpError = httpsError
  if (primary) {
    try {
      const info = await primary.sendMail({ from, to, ...(cc ? { cc } : {}), subject, text, html, ...(replyTo ? { replyTo } : {}) })
      return { sent: true, mode: 'smtp', messageId: info.messageId }
    } catch (err) {
      smtpError = err.message
      console.warn('[Mailer] Primary SMTP failed, using fallback:', err.message)
    }
  }

  try {
    const fallback = await getFallbackTransporter()
    const info = await fallback.sendMail({ from, to, ...(cc ? { cc } : {}), subject, text, html, ...(replyTo ? { replyTo } : {}) })
    const previewUrl = nodemailer.getTestMessageUrl(info)
    console.log(`[Mailer Fallback] To: ${to} | Subject: ${subject} | Preview: ${previewUrl}`)
    return { sent: true, mode: 'ethereal_fallback', messageId: info.messageId, previewUrl, smtpError }
  } catch (err) {
    console.error('[Mailer] Fallback failed:', err.message)
    return { sent: false, reason: smtpError || err.message }
  }
}

module.exports = { sendMail }
