import { Prisma } from "@prisma/client";
import {NextResponse} from "next/server";import {prisma} from "@/lib/prisma";import {context,canAccess,audit} from "@/lib/authorize";import {unlink} from "fs/promises";import path from "path";
async function canWriteInTransaction(
  tx: Prisma.TransactionClient,
  userId: number,
  householdId: number,
  category: string
) {
  const member = await tx.householdMember.findUnique({
    where: {
      userId_householdId: {
        userId,
        householdId,
      },
    },
  });

  if (!member || member.role === "VIEWER") {
    return false;
  }

  if (["OWNER", "ADMIN", "EDITOR"].includes(member.role)) {
    return true;
  }

  const permission = await tx.registerPermission.findUnique({
    where: {
      memberId_category: {
        memberId: member.id,
        category,
      },
    },
  });

  return (
    permission?.canWrite === true &&
    permission.householdId === householdId
  );
 } 
export async function DELETE(
  _: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const c = await context();

  if (!c) {
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401 }
    );
  }

  const { id } = await params;
  const documentId = Number(id);

  if (
    !Number.isSafeInteger(documentId) ||
    documentId <= 0 ||
    documentId > 2147483647
  ) {
    return NextResponse.json(
      { error: "Ungültige Dokument-ID." },
      { status: 400 }
    );
  }

  try {
    const deleted = await prisma.$transaction(async (tx) => {
      const d = await tx.document.findFirst({
        where: {
          id: documentId,
          householdId: c.householdId,
        },
      });

      if (
        !d ||
        !await canWriteInTransaction(
          tx, c.userId, c.householdId, d.category
        )
      ) {
        return null;
      }

      await tx.document.delete({
        where: {
          id: d.id,
          householdId: c.householdId,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "DOCUMENT_DELETED",
          detail: d.title,
          userId: c.userId,
          householdId: c.householdId,
        },
      });

      return d;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    if (!deleted) {
      return NextResponse.json(
        { error: "Nicht gefunden oder keine Berechtigung." },
        { status: 404 }
      );
    }

    if (deleted.fileName) {
      try {
        await unlink(
          path.join(
            process.env.DOCUMENT_STORAGE_DIR ||
              path.join(process.cwd(), "storage"),
            String(c.householdId),
            deleted.fileName
          )
        );
      } catch (error) {
        console.error("Dateibereinigung fehlgeschlagen:", error);
      }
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

  const { id } = await params;
  const documentId = Number(id);

  if (
    !Number.isSafeInteger(documentId) ||
    documentId <= 0 ||
    documentId > 2147483647
  ) {
    return NextResponse.json(
      { error: "Ungültige Dokument-ID." },
      { status: 400 }
    );
  }

  const b = await req.json().catch(() => null);

  if (
    !b ||
    typeof b !== "object" ||
    Array.isArray(b) ||
    (b.title !== undefined && typeof b.title !== "string") ||
    (b.note !== undefined && b.note !== null &&
      typeof b.note !== "string") ||
    (b.category !== undefined &&
      (typeof b.category !== "string" || !b.category.trim()))
  ) {
    return NextResponse.json(
      { error: "Ungültige Dokumentendaten." },
      { status: 400 }
    );
  }

  try {
    const x = await prisma.$transaction(async (tx) => {
      const d = await tx.document.findFirst({
        where: {
          id: documentId,
          householdId: c.householdId,
        },
      });

      if (
        !d ||
        !await canWriteInTransaction(
          tx, c.userId, c.householdId, d.category
        )
      ) {
        throw new Error("NO_PERMISSION");
      }

      const category = b.category ?? d.category;

      const register = await tx.register.findUnique({
        where: {
          householdId_name: {
            householdId: c.householdId,
            name: category,
          },
        },
      });

      if (!register) {
        throw new Error("REGISTER_NOT_FOUND");
      }

      if (
        !await canWriteInTransaction(
          tx, c.userId, c.householdId, category
        )
      ) {
        throw new Error("NO_PERMISSION");
      }

      const updated = await tx.document.update({
        where: {
          id: d.id,
          householdId: c.householdId,
        },
        data: {
          title: b.title,
          note: b.note,
          category,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "DOCUMENT_UPDATED",
          detail: updated.title,
          userId: c.userId,
          householdId: c.householdId,
        },
      });

      return updated;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    return NextResponse.json(x);

  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NO_PERMISSION") {
        return NextResponse.json(
          { error: "Keine Schreibberechtigung." },
          { status: 403 }
        );
      }

      if (error.message === "REGISTER_NOT_FOUND") {
        return NextResponse.json(
          { error: "Das Zielregister existiert nicht mehr." },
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