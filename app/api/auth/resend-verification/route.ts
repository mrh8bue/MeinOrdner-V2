import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendVerificationEmail } from "@/lib/mail";
import { createHash, randomBytes } from "node:crypto";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";

    if (!email || email.length > 254) {
      return NextResponse.json(
        { error: "Bitte eine gültige E-Mail-Adresse eingeben." },
        { status: 400 }
      );
    }

    const message =
      "Falls ein unbestätigtes Konto existiert, wird eine Bestätigungs-E-Mail versendet.";

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || user.emailVerifiedAt) {
      return NextResponse.json({ ok: true, message });
    }

    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const recentToken = await prisma.emailVerificationToken.findFirst({
      where: {
        userId: user.id,
        createdAt: { gt: new Date(Date.now() - 5 * 60 * 1000) },
      },
    });

    if (recentToken) {
      return NextResponse.json({ ok: true, message });
    }

    await prisma.emailVerificationToken.deleteMany({
      where: { userId: user.id },
    });

    await prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

   const verificationLink =
  `https://leitzordner-production.up.railway.app/verify-email?token=${verificationToken}`;

    await sendVerificationEmail(user.email, verificationLink);

    return NextResponse.json({ ok: true, message });
  } catch (error) {
    console.error("Bestätigungs-E-Mail erneut senden fehlgeschlagen:", error);
    return NextResponse.json(
      { error: "Die Anfrage konnte nicht verarbeitet werden." },
      { status: 500 }
    );
  }
}
