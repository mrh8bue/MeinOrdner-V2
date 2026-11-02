import {NextResponse} from "next/server";import {context,audit} from "@/lib/authorize";import {prisma} from "@/lib/prisma";import {randomUUID} from "crypto";
export async function POST(req:Request){const c=await context();if(!c||!["OWNER","ADMIN"].includes(c.member.role))return NextResponse.json({error:"forbidden"},{status:403});const b=await req.json();if(!b.email)return NextResponse.json({error:"E-Mail fehlt"},{status:400});if (!["EDITOR", "VIEWER"].includes(b.role)) {
  return NextResponse.json(
    { error: "Bitte eine gültige Rolle auswählen." },
    { status: 400 }
  );
}const token=randomUUID();const i=await prisma.invite.create({data:{email:String(b.email).toLowerCase(),role:b.role||"MEMBER",token,householdId:c.householdId,expiresAt:new Date(Date.now()+7*86400000)}});await audit("INVITE_CREATED",i.email);return NextResponse.json({inviteUrl:`/invite/${token}`})}