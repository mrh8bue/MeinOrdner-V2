import {NextResponse} from "next/server";import {prisma} from "@/lib/prisma";import bcrypt from "bcryptjs";import { randomBytes, createHash } from "node:crypto";
import { sendVerificationEmail } from "@/lib/mail";
import { headers } from "next/headers";
export async function POST(req: Request) {
  const b = await req.json();

  if (!b.name || !b.email || typeof b.password !== "string") {
    return NextResponse.json(
      { error: "Bitte alle Felder ausfüllen." },
      { status: 400 }
    );
  }

  const password = b.password;

  if (
    password.length < 12 ||
    password.length > 128 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    return NextResponse.json(
      {
        error:
          "Das Passwort muss 12–128 Zeichen enthalten, darunter Groß- und Kleinbuchstaben, eine Zahl und ein Sonderzeichen.",
      },
      { status: 400 }
    );
  }
  if (await prisma.user.findUnique({
  where: { email: b.email.toLowerCase() }
})) {
  return NextResponse.json(
    { error: "E-Mail bereits registriert." },
    { status: 409 }
  );
}

const u = await prisma.user.create({
  data: {
    name: b.name,
    email: b.email.toLowerCase(),
    passwordHash: await bcrypt.hash(b.password, 12)
  }
});

const h = await prisma.household.create({
  data: {
    name: b.householdName || `${b.name}s Haushalt`,
    registers: {
      create: [
        { name: "Wohnen", icon: "Home", accent: "#d26b50", position: 0 },
        { name: "Versicherungen", icon: "ShieldCheck", accent: "#cfaa38", position: 1 },
        { name: "Gesundheit", icon: "HeartPulse", accent: "#6e9d87", position: 2 },
        { name: "Fahrzeuge", icon: "Car", accent: "#6687a6", position: 3 },
        { name: "Rechnungen", icon: "ReceiptText", accent: "#8c72a3", position: 4 },
        { name: "Verträge", icon: "FileCheck2", accent: "#b77762", position: 5 },
        { name: "Steuern", icon: "Landmark", accent: "#6d8d78", position: 6 }
      ]
    }
  }
});

await prisma.householdMember.create({
  data: {
    userId: u.id,
    householdId: h.id,
    role: "OWNER"
  }
});
  const verificationToken = randomBytes(32).toString("hex");
const verificationTokenHash = createHash("sha256")
  .update(verificationToken) 
 .digest("hex");
 await prisma.emailVerificationToken.create({
  data: {
    userId: u.id,
    tokenHash: verificationTokenHash,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  },
});

const appUrl = process.env.APP_URL || "http://localhost:3000";
const verificationLink = `${appUrl}/verify-email?token=${verificationToken}`;
  await sendVerificationEmail(u.email, verificationLink);
  return NextResponse.json({
  ok: true,
  message: "Registrierung erfolgreich. Bitte bestätige deine E-Mail-Adresse.",
});
}
 
