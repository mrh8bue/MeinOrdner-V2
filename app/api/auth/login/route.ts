import {NextResponse} from "next/server";import {prisma} from "@/lib/prisma";import bcrypt from "bcryptjs";import {createSession} from "@/lib/auth";
import {
  isLoginBlocked,
  recordFailedLogin,
  resetFailedLogins
} from "@/lib/login-protection";
export async function POST(req:Request){const b=await req.json();const ipAddress =
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
  req.headers.get("x-real-ip") ||
  "unknown";
  const email = String(b.email || "").trim().toLowerCase();

if (await isLoginBlocked(email)) {
  return NextResponse.json(
    { error: "Zu viele Anmeldeversuche. Bitte versuche es in 15 Minuten erneut." },
    { status: 429 }
  );
}const u=await prisma.user.findUnique({where:{email:email},include:{memberships:true}});const passwordValid =
  u && typeof b.password === "string"
    ? await bcrypt.compare(b.password, u.passwordHash)
    : false;

if (!u || !passwordValid || !u.memberships[0]) {
 await recordFailedLogin(email, ipAddress);

  return NextResponse.json(
    { error: "E-Mail oder Passwort ist falsch." },
    { status: 401 }
  );
}if (!u.emailVerifiedAt) {
  return NextResponse.json(
    { error: "Bitte bestätige zuerst deine E-Mail-Adresse." },
    { status: 403 }
  );
}const selectedMembership =
  u.memberships.find(m => m.role === "VIEWER" || m.role === "EDITOR")
  ?? u.memberships[0];

await createSession({
  userId: u.id,
  householdId: selectedMembership.householdId
});

await resetFailedLogins(email);

return NextResponse.json({ ok: true });
}