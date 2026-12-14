import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { context } from "@/lib/authorize";

export async function PATCH(req: Request) {
  const c = await context();

  if (!c) {
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401 }
    );
  }

  if (!["OWNER", "ADMIN"].includes(c.member.role)) {
    return NextResponse.json(
      { error: "Keine Berechtigung." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const ids = body?.ids;

  if (
    !Array.isArray(ids) ||
    !ids.every(
      (id) =>
        Number.isSafeInteger(id) &&
        id > 0 &&
        id <= 2147483647
    ) ||
    new Set(ids).size !== ids.length
  ) {
    return NextResponse.json(
      { error: "Ungültige Registerreihenfolge." },
      { status: 400 }
    );
  }

  try {
    const success = await prisma.$transaction(async (tx) => {
      const registers = await tx.register.findMany({
        where: {
          householdId: c.householdId,
        },
        select: {
          id: true,
        },
      });

      const allowed = new Set(
        registers.map((r) => r.id)
      );

      if (
        ids.length !== registers.length ||
        !ids.every((id) => allowed.has(id))
      ) {
        return false;
      }

      for (let position = 0; position < ids.length; position++) {
        await tx.register.update({
          where: {
            id: ids[position],
          },
          data: {
            position,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: "REGISTERS_REORDERED",
          detail: ids.join(", "),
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
        { error: "Die Registerliste ist nicht mehr aktuell oder ungültig." },
        { status: 409 }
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