const nodemailer = require('nodemailer')

let transporter = null

function getTransporter() {
  if (transporter) return transporter
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null
  }
  const port = Number(process.env.SMTP_PORT || 587)
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  })
  return transporter
}

async function sendMail({ to, subject, text, html }) {
  const tx = getTransporter()
  if (!tx) {
    return { sent: false, reason: 'smtp_not_configured' }
  }
  try {
    const from = process.env.SMTP_FROM || `AuditFlow HR <${process.env.SMTP_USER}>`
    const info = await tx.sendMail({ from, to, subject, text, html })
    return { sent: true, messageId: info.messageId }
  } catch (err) {
    console.error('[Mailer] Failed to send email:', err.message)
    return { sent: false, reason: err.message }
  }
}

module.exports = { sendMail }
