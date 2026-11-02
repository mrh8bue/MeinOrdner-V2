import {prisma} from "@/lib/prisma";import {getSession} from "@/lib/auth";
export async function context(){const s=await getSession();if(!s)return null;const m=await prisma.householdMember.findUnique({where:{userId_householdId:{userId:s.userId,householdId:s.householdId}}});return m?{...s,member:m}:null}
export async function canAccess(category:string,write=false){const c=await context();if(!c)return false;if(c.member.role==="OWNER"||c.member.role==="ADMIN")return true;if(c.member.role==="EDITOR")return true;
if(c.member.role==="VIEWER")return !write;const p=await prisma.registerPermission.findUnique({where:{memberId_category:{memberId:c.member.id,category}}});return !!p&&(write?p.canWrite:p.canRead)}
export async function audit(action:string,detail?:string){const c=await context();if(c)await prisma.auditLog.create({data:{action,detail,userId:c.userId,householdId:c.householdId}})}
