import {NextResponse} from "next/server";import {prisma} from "@/lib/prisma";import bcrypt from "bcryptjs";import { randomBytes, createHash } from "node:crypto";
import { sendVerificationEmail } from "@/lib/mail";
import { headers } from "next/headers";
export async function POST(req:Request){const b=await req.json();if(!b.name||!b.email||!b.password||b.password.length<8)return NextResponse.json({error:"Bitte alle Felder ausfüllen; Passwort mindestens 8 Zeichen."},{status:400});if(await prisma.user.findUnique({where:{email:b.email.toLowerCase()}}))return NextResponse.json({error:"E-Mail bereits registriert."},{status:409});const u=await prisma.user.create({data:{name:b.name,email:b.email.toLowerCase(),passwordHash:await bcrypt.hash(b.password,12)}});const h=await prisma.household.create({data:{name:b.householdName||`${b.name}s Haushalt`}});await prisma.householdMember.create({data:{userId:u.id,householdId:h.id,role:"OWNER"}});const verificationToken = randomBytes(32).toString("hex");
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
const verificationLink =
 `https://leitzordner-production.up.railway.app/verify-email?token=${verificationToken}`;
  await sendVerificationEmail(u.email, verificationLink);
  return NextResponse.json({
  ok: true,
  message: "Registrierung erfolgreich. Bitte bestätige deine E-Mail-Adresse.",
});
}
 
