import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { context, audit } from "@/lib/authorize";

function canManageRegisters(role: string) {
  return ["OWNER", "ADMIN"].includes(role);
}

export async function GET() {
  const c = await context();

  if (!c) {
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401 }
    );
  }

  let registers = await prisma.register.findMany({
    where: {
      householdId: c.householdId,
    },
    orderBy: [
      { position: "asc" },
      { id: "asc" },
    ],
  });

  if (
    !["OWNER", "ADMIN", "EDITOR", "VIEWER"].includes(
      c.member.role
    )
  ) {
    const permissions =
      await prisma.registerPermission.findMany({
        where: {
          memberId: c.member.id,
          householdId: c.householdId,
          canRead: true,
        },
      });

    const allowed = new Set(
      permissions.map((p) => p.category)
    );

    registers = registers.filter((r) =>
      allowed.has(r.name)
    );
  }

  return NextResponse.json(registers);
}
export async function POST(req: Request) {
  const c = await context();

  if (!c) {
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401 }
    );
  }

  if (!canManageRegisters(c.member.role)) {
    return NextResponse.json(
      { error: "Keine Berechtigung." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const name =
    typeof body?.name === "string"
      ? body.name.trim()
      : "";

  if (!name || name.length > 100) {
    return NextResponse.json(
      { error: "Ungültiger Registername." },
      { status: 400 }
    );
  }

  const existing = await prisma.register.findUnique({
    where: {
      householdId_name: {
        householdId: c.householdId,
        name,
      },
    },
  });

  if (existing) {
    return NextResponse.json(
      { error: "Dieses Register existiert bereits." },
      { status: 409 }
    );
  }

   try {
    const register = await prisma.$transaction(async (tx) => {
      const last = await tx.register.findFirst({
        where: {
          householdId: c.householdId,
        },
        orderBy: {
          position: "desc",
        },
      });
      const created = await tx.register.create({
        data: {
          name,
          icon: "FileText",
          accent: "#8b8f83",
          position: (last?.position ?? -1) + 1,
          householdId: c.householdId,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "REGISTER_CREATED",
          detail: created.name,
          userId: c.userId,
          householdId: c.householdId,
        },
      });

            return created;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    return NextResponse.json(register, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Dieses Register existiert bereits." },
        { status: 409 }
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        {
          error: "Gleichzeitige Änderung erkannt. Bitte erneut versuchen.",
        },
        { status: 409 }
      );
    }
    throw error;
  }
}