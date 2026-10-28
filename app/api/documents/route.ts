import { recognize } from "tesseract.js";
import {NextResponse} from "next/server";import {prisma} from "@/lib/prisma";import {context,canAccess,audit} from "@/lib/authorize";import {mkdir,writeFile} from "fs/promises";import path from "path";export const runtime="nodejs";
export async function GET(){const c=await context();if(!c)return NextResponse.json({error:"unauthorized"},{status:401});let ds=await prisma.document.findMany({where:{householdId:c.householdId},orderBy:{createdAt:"desc"}});if(!["OWNER","ADMIN"].includes(c.member.role)){const ps=await prisma.registerPermission.findMany({where:{memberId:c.member.id,canRead:true}});const allowed=new Set(ps.map(p=>p.category));ds=ds.filter(d=>allowed.has(d.category))}return NextResponse.json(ds.map(d=>({...d,blocks:d.blocks?JSON.parse(d.blocks):undefined,fileUrl:d.fileName?`/api/files/${d.id}`:undefined})))}
export async function POST(req:Request){const c=await context();if(!c)return NextResponse.json({error:"unauthorized"},{status:401});const f=await req.formData(),file=f.get("file") as File|null,category=String(f.get("category")||"Sonstiges");if(!file)return NextResponse.json({error:"Datei fehlt"},{status:400});if(!await canAccess(category,true))return NextResponse.json({error:"Keine Schreibberechtigung für dieses Register."},{status:403});const dir=path.join(process.env.DOCUMENT_STORAGE_DIR||path.join(process.cwd(),"storage"),String(c.householdId));await mkdir(dir,{recursive:true});const fn=`${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;await writeFile(path.join(dir,fn),Buffer.from(await file.arrayBuffer()));
let ocrText = "";

if (file.type === "image/jpeg" || file.type === "image/png") {
  try {
    const result = await recognize(
  path.join(dir, fn),
  "deu",
  { workerPath: path.join(process.cwd(), "node_modules/tesseract.js/src/worker-script/node/index.js") }
);
    ocrText = result.data.text;
  } catch (error) {
    console.error("OCR-Fehler:", error);
  }
}const d=await prisma.document.create({data:{title:file.name.replace(/\.[^/.]+$/,""),category,date:new Date().toLocaleDateString("de-DE"),meta:`${file.type.includes("pdf")?"PDF":file.type.startsWith("image/")?"Bild":"Upload"} · ${(file.size/1024/1024).toFixed(1)} MB`,mimeType:file.type,fileName:fn,householdId:c.householdId,ocrText}});await audit("DOCUMENT_UPLOADED",d.title);return NextResponse.json({...d,fileUrl:`/api/files/${d.id}`})}