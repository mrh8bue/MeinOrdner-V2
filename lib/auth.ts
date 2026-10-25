import {SignJWT,jwtVerify} from "jose"; import {cookies} from "next/headers";
const authSecret=process.env.AUTH_SECRET;
if(process.env.NODE_ENV==="production"&&(!authSecret||authSecret.length<32))throw new Error("AUTH_SECRET must be set to at least 32 characters");
const secret=new TextEncoder().encode(authSecret||"local-development-only-change-me");
export async function createSession(p:{userId:number;householdId:number}){const t=await new SignJWT(p).setProtectedHeader({alg:"HS256"}).setIssuedAt().setExpirationTime("7d").sign(secret);(await cookies()).set("meinordner_session",t,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:604800});}
export async function getSession(){const t=(await cookies()).get("meinordner_session")?.value;if(!t)return null;try{const {payload}=await jwtVerify(t,secret);return {userId:Number(payload.userId),householdId:Number(payload.householdId)}}catch{return null}}
export async function clearSession(){(await cookies()).delete("meinordner_session")}