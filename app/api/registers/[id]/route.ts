import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { context } from "@/lib/authorize";

function canManageRegisters(role: string) {
  return ["OWNER", "ADMIN"].includes(role);
}

function parseRegisterId(value: string) {
  if (!/^[0-9]+$/.test(value)) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) &&
    id > 0 &&
    id <= 2147483647
    ? id
    : null;
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id } = await params;
  const registerId = parseRegisterId(id);

  if (registerId === null) {
    return NextResponse.json(
      { error: "Ungültige Register-ID." },
      { status: 400 }
    );
  }

    const body = await req.json().catch(() => null);

  const name =
    typeof body?.name === "string"
      ? body.name.trim()
      : "";

  const accent =
    typeof body?.accent === "string"
      ? body.accent.trim()
      : "";

  if (!name || name.length > 100) {
    return NextResponse.json(
      { error: "Ungültiger Registername." },
      { status: 400 }
    );
  }

  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) {
    return NextResponse.json(
      { error: "Ungültige Registerfarbe." },
      { status: 400 }
    );
  }

     try {
    const updated = await prisma.$transaction(async (tx) => {
      const register = await tx.register.findFirst({
        where: {
          id: registerId,
          householdId: c.householdId,
        },
      });

      if (!register) {
        return null;
      }

      if (register.name !== name) {
                const conflictingDocuments = await tx.document.count({
          where: {
            householdId: c.householdId,
            category: name,
          },
        });

        const conflictingPermissions = await tx.registerPermission.count({
          where: {
            householdId: c.householdId,
            category: name,
          },
        });

        if (
          conflictingDocuments > 0 ||
          conflictingPermissions > 0
        ) {
          throw new Error("REGISTER_NAME_CONFLICT");
        }
        await tx.document.updateMany({
          where: {
            householdId: c.householdId,
            category: register.name,
          },
          data: {
            category: name,
          },
        });

        await tx.registerPermission.updateMany({
          where: {
            householdId: c.householdId,
            category: register.name,
          },
          data: {
            category: name,
          },
        });
      }

      const result = await tx.register.update({
        where: {
          id: register.id,
        },
        data: {
          name,
          accent,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "REGISTER_UPDATED",
          detail: `${register.name} → ${name}`,
          userId: c.userId,
          householdId: c.householdId,
        },
      });

      return result;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Register nicht gefunden." },
        { status: 404 }
      );
    }

    return NextResponse.json(updated);
    } catch (error) {
    if (
      error instanceof Error &&
      error.message === "REGISTER_NAME_CONFLICT"
    ) {
      return NextResponse.json(
        {
          error: "Dieser Registername wird bereits von Dokumenten oder Berechtigungen verwendet.",
        },
        { status: 409 }
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "Der Registername oder eine Berechtigung steht im Konflikt mit einem vorhandenen Eintrag." },
          { status: 409 }
        );
      }

      if (error.code === "P2034") {
        return NextResponse.json(
          { error: "Gleichzeitige Änderung erkannt. Bitte erneut versuchen." },
          { status: 409 }
        );
      }
    }

    throw error;
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id } = await params;
  const registerId = parseRegisterId(id);

  if (registerId === null) {
    return NextResponse.json(
      { error: "Ungültige Register-ID." },
      { status: 400 }
    );
  }

    try {
    const result = await prisma.$transaction(async (tx) => {
      const register = await tx.register.findFirst({
        where: {
          id: registerId,
          householdId: c.householdId,
        },
      });

      if (!register) {
        return "NOT_FOUND";
      }

      const documentCount = await tx.document.count({
        where: {
          householdId: c.householdId,
          category: register.name,
        },
      });

      if (documentCount > 0) {
        return "HAS_DOCUMENTS";
      }

      await tx.registerPermission.deleteMany({
        where: {
          householdId: c.householdId,
          category: register.name,
        },
      });

      await tx.register.delete({
        where: {
          id: register.id,
          householdId: c.householdId,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "REGISTER_DELETED",
          detail: register.name,
          userId: c.userId,
          householdId: c.householdId,
        },
      });

      return "DELETED";
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    if (result === "NOT_FOUND") {
      return NextResponse.json(
        { error: "Register nicht gefunden." },
        { status: 404 }
      );
    }

    if (result === "HAS_DOCUMENTS") {
      return NextResponse.json(
        { error: "Dieses Register enthält noch Dokumente und kann nicht gelöscht werden." },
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