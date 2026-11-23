import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createHash } from "node:crypto";

export async function POST(req: Request) {
  try {
    const { token } = await req.json();

    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
      return NextResponse.json(
        { error: "Ungültiger Bestätigungslink." },
        { status: 400 }
      );
    }

    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const verification = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
    });
    console.log("Bestätigungstoken gefunden:", !!verification);

    if (!verification || verification.expiresAt <= new Date()) {
      return NextResponse.json(
        { error: "Der Bestätigungslink ist ungültig oder abgelaufen." },
        { status: 400 }
      );
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: verification.userId },
        data: { emailVerifiedAt: new Date() },
      }),
      prisma.emailVerificationToken.deleteMany({
        where: { userId: verification.userId },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      message: "E-Mail-Adresse erfolgreich bestätigt.",
    });
  } catch (error) {
    console.error("E-Mail-Bestätigung fehlgeschlagen:", error);

    return NextResponse.json(
      { error: "Die E-Mail-Bestätigung ist fehlgeschlagen." },
      { status: 500 }
    );
  }
}