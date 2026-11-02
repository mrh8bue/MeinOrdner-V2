import {NextResponse} from "next/server";import {prisma} from "@/lib/prisma";import bcrypt from "bcryptjs";import {createSession} from "@/lib/auth";
export async function POST(req:Request){const b=await req.json();const u=await prisma.user.findUnique({where:{email:String(b.email).toLowerCase()},include:{memberships:true}});if(!u||!await bcrypt.compare(b.password,u.passwordHash)||!u.memberships[0])return NextResponse.json({error:"E-Mail oder Passwort ist falsch."},{status:401});if (!u.emailVerifiedAt) {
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
});return NextResponse.json({ok:true})}