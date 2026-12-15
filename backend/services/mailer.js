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
    connectionTimeout: 10000,
    greetingTimeout: 10000,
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
    auth: { user: account.user, pass: account.pass },
  })
  return etheralTransporter
}

async function sendMail({ to, cc, subject, text, html, fromName, replyTo }) {
  const smtpAddr = process.env.SMTP_USER || 'hr@auditflow.local'
  const from = fromName
    ? `${fromName} (via AuditFlow) <${smtpAddr}>`
    : (process.env.SMTP_FROM || `AuditFlow <${smtpAddr}>`)
  const primary = getSmtpTransporter()

  let smtpError = null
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
    return { sent: false, reason: err.message }
  }
}

module.exports = { sendMail }
