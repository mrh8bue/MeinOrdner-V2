import { recognize, createWorker } from "tesseract.js";
import { Prisma } from "@prisma/client";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = path.join(
  process.cwd(),
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
);
import {NextResponse} from "next/server";import {prisma} from "@/lib/prisma";import {context,canAccess,audit} from "@/lib/authorize";import {mkdir,writeFile,unlink} from "fs/promises";import path from "path";export const runtime="nodejs";
export async function GET(){const c=await context();if(!c)return NextResponse.json({error:"unauthorized"},{status:401});let ds=await prisma.document.findMany({where:{householdId:c.householdId},orderBy:{createdAt:"desc"}});if(!["OWNER","ADMIN","EDITOR","VIEWER"].includes(c.member.role)){const ps=await prisma.registerPermission.findMany({where:{memberId:c.member.id,canRead:true}});const allowed=new Set(ps.map(p=>p.category));ds=ds.filter(d=>allowed.has(d.category))}return NextResponse.json(ds.map(d=>({...d,blocks:d.blocks?JSON.parse(d.blocks):undefined,fileUrl:d.fileName?`/api/files/${d.id}`:undefined})))}
export async function POST(req:Request){const c=await context();if(!c)return NextResponse.json({error:"unauthorized"},{status:401});const f=await req.formData(),file=f.get("file") as File|null,category=String(f.get("category")||"Sonstiges");if(!file)return NextResponse.json({error:"Datei fehlt"},{status:400});if(!await canAccess(category,true))return NextResponse.json({error:"Keine Schreibberechtigung für dieses Register."},{status:403});const existingRegister = await prisma.register.findUnique({
  where: {
    householdId_name: {
      householdId: c.householdId,
      name: category,
    },
  },
});

if (!existingRegister) {
  return NextResponse.json(
    { error: "Dieses Register existiert nicht mehr." },
    { status: 409 }
  );
}const dir=path.join(process.env.DOCUMENT_STORAGE_DIR||path.join(process.cwd(),"storage"),String(c.householdId));await mkdir(dir,{recursive:true});const fn=`${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;const fileBuffer = Buffer.from(await file.arrayBuffer());
await writeFile(path.join(dir, fn), fileBuffer);
let ocrText = "";
let ocrPositions: string[] = [];

if (file.type === "image/jpeg" || file.type === "image/png") {
  try {
    const result = await recognize(
  path.join(dir, fn),
  "deu",
  { workerPath: path.join(process.cwd(), "node_modules/tesseract.js/src/worker-script/node/index.js") }
);
    if (result.data.tsv) ocrPositions.push(result.data.tsv);
  } catch (error) {
    console.error("OCR-Fehler:", error);
  }
  }
  if (file.type === "application/pdf") {
    try {
const pdfData = new Uint8Array(fileBuffer);
const pdf = await pdfjsLib.getDocument({ data: pdfData, useSystemFonts: true }).promise;
for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 2 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const context = canvas.getContext("2d");
  await page.render({
 canvas: canvas as unknown as HTMLCanvasElement,
  canvasContext: context as unknown as CanvasRenderingContext2D,
  viewport,
}).promise;
const imageBuffer = canvas.toBuffer("image/png");
const worker = await createWorker("deu", 1, {
  workerPath: path.join(
    process.cwd(),
    "node_modules/tesseract.js/src/worker-script/node/index.js"
  ),
});

const result = await worker.recognize(
  imageBuffer,
  {},
  { text: true, tsv: true }
);

await worker.terminate();
ocrText += result.data.text + "\n";
if (result.data.tsv) ocrPositions.push(result.data.tsv);
console.log("OCR-Positionsdaten vorhanden:", Boolean(result.data.tsv));
}

  } catch (error) {
   console.error("PDF-OCR-Fehler:", error instanceof Error ? error.stack : error);
  }
    }
try {
  const d = await prisma.$transaction(async (tx) => {
    const register = await tx.register.findFirst({
      where: {
        id: existingRegister.id,
        householdId: c.householdId,
        name: category,
      },
    });

    if (!register) {
      throw new Error("REGISTER_CHANGED");
    }
    const member = await tx.householdMember.findUnique({
      where: {
        userId_householdId: {
          userId: c.userId,
          householdId: c.householdId,
        },
      },
    });

    if (!member || member.role === "VIEWER") {
      throw new Error("WRITE_PERMISSION_CHANGED");
    }

    if (!["OWNER", "ADMIN", "EDITOR"].includes(member.role)) {
      const permission = await tx.registerPermission.findUnique({
        where: {
          memberId_category: {
            memberId: member.id,
            category,
          },
        },
      });

      if (
        !permission?.canWrite ||
        permission.householdId !== c.householdId
      ) {
        throw new Error("WRITE_PERMISSION_CHANGED");
      }
    }
    return await tx.document.create({
      data: {
        title: file.name.replace(/\.[^/.]+$/, ""),
        category,
        date: new Date().toLocaleDateString("de-DE"),
        meta: `${file.type.includes("pdf") ? "PDF" : file.type.startsWith("image/") ? "Bild" : "Upload"} · ${(file.size / 1024 / 1024).toFixed(1)} MB`,
        mimeType: file.type,
        fileName: fn,
        householdId: c.householdId,
        ocrText,
        ocrPositions,
      },
    });
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });

  await audit("DOCUMENT_UPLOADED", d.title);

  return NextResponse.json({
    ...d,
    fileUrl: `/api/files/${d.id}`,
  });

} catch (error) {
  if (
    error instanceof Error &&
    error.message === "WRITE_PERMISSION_CHANGED"
  ) {
    await unlink(path.join(dir, fn)).catch(console.error);

    return NextResponse.json(
      {
        error: "Du hast keine Schreibberechtigung mehr für dieses Register.",
      },
      { status: 403 }
    );
  }

  if (
    (error instanceof Error &&
      error.message === "REGISTER_CHANGED") ||
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034")
  ) {
    await unlink(path.join(dir, fn)).catch(console.error);

    return NextResponse.json(
      {
        error: "Das Register wurde zwischenzeitlich geändert. Bitte versuche den Upload erneut.",
      },
      { status: 409 }
    );
  }

  throw error;
}
}