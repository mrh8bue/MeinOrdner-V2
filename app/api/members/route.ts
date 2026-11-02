import {NextResponse} from "next/server";import {context} from "@/lib/authorize";import {prisma} from "@/lib/prisma";
export async function GET(){const c=await context();if(!c)return NextResponse.json({error:"unauthorized"},{status:401});const ms=await prisma.householdMember.findMany({where:{householdId:c.householdId},include:{user:true,permissions:true}});return NextResponse.json(ms.map(m=>({id:m.id,name:m.user.name,email:m.user.email,role:m.role,permissions:m.permissions})))}
export async function PATCH(req:Request){const c=await context();if(!c||!["OWNER","ADMIN"].includes(c.member.role))return NextResponse.json({error:"forbidden"},{status:403});const b=await req.json();const target=await prisma.householdMember.findFirst({where:{id:Number(b.memberId),householdId:c.householdId}});if(!target)return NextResponse.json({error:"not found"},{status:404});if (b.role) {
  if (target.role === "OWNER" || !["EDITOR", "VIEWER"].includes(b.role)) {
    return NextResponse.json(
      { error: "Diese Rollenänderung ist nicht erlaubt." },
      { status: 403 }
    );
  }
  await prisma.householdMember.update({
    where: { id: target.id },
    data: { role: b.role }
  });
}if(b.category)await prisma.registerPermission.upsert({where:{memberId_category:{memberId:target.id,category:b.category}},create:{memberId:target.id,householdId:c.householdId,category:b.category,canRead:!!b.canRead,canWrite:!!b.canWrite},update:{canRead:!!b.canRead,canWrite:!!b.canWrite}});return NextResponse.json({ok:true})}
export async function DELETE(req: Request) {
  const c = await context();

  if (!c || c.member.role !== "OWNER") {
    return NextResponse.json(
      { error: "Keine Berechtigung." },
      { status: 403 }
    );
  }

  const b = await req.json();

  if (!Number.isInteger(b.memberId)) {
    return NextResponse.json(
      { error: "Ungültiges Mitglied." },
      { status: 400 }
    );
  }

  const target = await prisma.householdMember.findFirst({
    where: {
      id: b.memberId,
      householdId: c.householdId
    }
  });

  if (!target || target.role === "OWNER" || target.id === c.member.id) {
    return NextResponse.json(
      { error: "Dieses Mitglied kann nicht entfernt werden." },
      { status: 403 }
    );
  }

  await prisma.householdMember.delete({
    where: { id: target.id }
  });

  return NextResponse.json({ ok: true });
}