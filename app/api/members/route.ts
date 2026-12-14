import { Prisma } from "@prisma/client";
import {NextResponse} from "next/server";import {context} from "@/lib/authorize";import {prisma} from "@/lib/prisma";
export async function GET(){const c=await context();if(!c)return NextResponse.json({error:"unauthorized"},{status:401});const ms=await prisma.householdMember.findMany({where:{householdId:c.householdId},include:{user:true,permissions:true}});return NextResponse.json(ms.map(m=>({id:m.id,name:m.user.name,email:m.user.email,role:m.role,permissions:m.permissions})))}
export async function PATCH(req: Request) {
  const c = await context();

  if (!c || !["OWNER", "ADMIN"].includes(c.member.role)) {
    return NextResponse.json(
      { error: "Keine Berechtigung." },
      { status: 403 }
    );
  }

  const b = await req.json().catch(() => null);
  const memberId = Number(b?.memberId);

  if (
    !b ||
    !Number.isSafeInteger(memberId) ||
    memberId <= 0 ||
    memberId > 2147483647
  ) {
    return NextResponse.json(
      { error: "Ungültiges Mitglied." },
      { status: 400 }
    );
  }

  if (
    b.category !== undefined &&
    (typeof b.category !== "string" ||
      !b.category.trim())
  ) {
    return NextResponse.json(
      { error: "Ungültiges Register." },
      { status: 400 }
    );
  }
  if (
    b.category !== undefined &&
    (
      typeof b.canRead !== "boolean" ||
      typeof b.canWrite !== "boolean"
    )
  ) {
    return NextResponse.json(
      { error: "Ungültige Registerberechtigungen." },
      { status: 400 }
    );
  }
  try {
    await prisma.$transaction(async (tx) => {
      const manager = await tx.householdMember.findUnique({
        where: {
          userId_householdId: {
            userId: c.userId,
            householdId: c.householdId,
          },
        },
      });

      if (
        !manager ||
        !["OWNER", "ADMIN"].includes(manager.role)
      ) {
        throw new Error("NO_PERMISSION");
      }

      const target = await tx.householdMember.findFirst({
        where: {
          id: memberId,
          householdId: c.householdId,
        },
      });

      if (!target) {
        throw new Error("MEMBER_NOT_FOUND");
      }

      if (b.role !== undefined) {
        if (
          target.role === "OWNER" ||
          !["EDITOR", "VIEWER"].includes(b.role)
        ) {
          throw new Error("INVALID_ROLE");
        }

        await tx.householdMember.update({
          where: {
            id: target.id,
            householdId: c.householdId,
          },
          data: {
            role: b.role,
          },
        });
      }

      if (b.category !== undefined) {
        const register = await tx.register.findUnique({
          where: {
            householdId_name: {
              householdId: c.householdId,
              name: b.category,
            },
          },
        });

        if (!register) {
          throw new Error("REGISTER_NOT_FOUND");
        }

        await tx.registerPermission.upsert({
          where: {
            memberId_category: {
              memberId: target.id,
              category: register.name,
            },
          },
          create: {
            memberId: target.id,
            householdId: c.householdId,
            category: register.name,
            canRead: !!b.canRead,
            canWrite: !!b.canWrite,
          },
          update: {
            canRead: !!b.canRead,
            canWrite: !!b.canWrite,
          },
        });
      }
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    return NextResponse.json({ ok: true });

  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NO_PERMISSION") {
        return NextResponse.json(
          { error: "Keine Berechtigung." },
          { status: 403 }
        );
      }

      if (error.message === "MEMBER_NOT_FOUND") {
        return NextResponse.json(
          { error: "Mitglied nicht gefunden." },
          { status: 404 }
        );
      }

      if (error.message === "INVALID_ROLE") {
        return NextResponse.json(
          { error: "Diese Rollenänderung ist nicht erlaubt." },
          { status: 403 }
        );
      }

      if (error.message === "REGISTER_NOT_FOUND") {
        return NextResponse.json(
          { error: "Dieses Register existiert nicht mehr." },
          { status: 409 }
        );
      }
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "Gleichzeitige Änderung erkannt. Bitte erneut versuchen." },
        { status: 409 }
      );
    }

    throw error;
  }
}
export async function DELETE(req: Request) {
  const c = await context();

  if (!c || c.member.role !== "OWNER") {
    return NextResponse.json(
      { error: "Keine Berechtigung." },
      { status: 403 }
    );
  }

  const b = await req.json().catch(() => null);

  if (
    !b ||
    !Number.isSafeInteger(b.memberId) ||
    b.memberId <= 0 ||
    b.memberId > 2147483647
  ) {
    return NextResponse.json(
      { error: "Ungültiges Mitglied." },
      { status: 400 }
    );
  }

  try {
    const success = await prisma.$transaction(async (tx) => {
      const owner = await tx.householdMember.findUnique({
        where: {
          userId_householdId: {
            userId: c.userId,
            householdId: c.householdId,
          },
        },
      });

      if (!owner || owner.role !== "OWNER") {
        return false;
      }

      const target = await tx.householdMember.findFirst({
        where: {
          id: b.memberId,
          householdId: c.householdId,
        },
      });

      if (
        !target ||
        target.role === "OWNER" ||
        target.id === owner.id
      ) {
        return false;
      }

      await tx.registerPermission.deleteMany({
        where: {
          memberId: target.id,
          householdId: c.householdId,
        },
      });

      await tx.householdMember.delete({
        where: {
          id: target.id,
          householdId: c.householdId,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "MEMBER_REMOVED",
          detail: String(target.id),
          userId: c.userId,
          householdId: c.householdId,
        },
      });

      return true;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    if (!success) {
      return NextResponse.json(
        { error: "Dieses Mitglied kann nicht entfernt werden." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true });

  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "Gleichzeitige Änderung erkannt. Bitte erneut versuchen." },
        { status: 409 }
      );
    }

    throw error;
  }
}