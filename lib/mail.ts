export async function sendVerificationEmail(
  recipient: string,
  verificationLink: string
) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Haushaltsordner <noreply@steinbeis-industrial-it.com>",
      to: [recipient],
      subject: "Leitzordner – E-Mail-Adresse bestätigen",
      text: `Willkommen beim Haushaltsordner!

Bitte bestätige deine E-Mail-Adresse über diesen Link:

${verificationLink}

Falls du dich nicht registriert hast, kannst du diese Nachricht ignorieren.`,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Resend-Fehler: ${response.status} ${error}`);
  }
}