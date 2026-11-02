import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

export async function sendVerificationEmail(
  recipient: string,
  verificationLink: string
) {
  await transporter.sendMail({
    from: process.env.SMTP_USER,
    to: recipient,
    subject: "MVP Haushaltsordner – E-Mail-Adresse bestätigen",
    text: `Willkommen beim MVP Haushaltsordner!

Bitte bestätige deine E-Mail-Adresse über diesen Link:

${verificationLink}

Falls du dich nicht registriert hast, kannst du diese Nachricht ignorieren.`,
  });
}