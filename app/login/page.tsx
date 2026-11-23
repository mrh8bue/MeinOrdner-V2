"use client";import {useState} from "react";import {useRouter} from "next/navigation";import {FolderLock,ShieldCheck} from "lucide-react";
export default function Login(){const r=useRouter(),[mode,setMode]=useState("login"),[err,setErr]=useState(""),[resendEmail,setResendEmail]=useState("");async function submit(e:any){e.preventDefault();const b=Object.fromEntries(new FormData(e.currentTarget).entries()),res=await fetch(`/api/auth/${mode}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}),d=await res.json();if(!res.ok){setErr(d.error);return}if(mode==="register"){setErr("Registrierung erfolgreich! Bitte prüfe dein E-Mail-Postfach und bestätige deine E-Mail-Adresse.");return}r.push("/");r.refresh()}async function resendVerification() {
  setErr("");

  if (!resendEmail.trim()) {
    setErr("Bitte gib deine E-Mail-Adresse ein.");
    return;
  }

  try {
    const res = await fetch("/api/auth/resend-verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: resendEmail.trim() }),
    });

    const data = await res.json();

    setErr(data.message || data.error || "Die Anfrage wurde verarbeitet.");
  } catch {
    setErr("Die Anfrage konnte nicht verarbeitet werden.");
  }
}return <main className="authShell"><section className="authIntro"><div className="authLogo"><img
  src="/logo_2026_neu.png"
  alt="Pilot digitaler Haushaltsordner"
  style={{ width: "200px", maxWidth: "100%", height: "auto" }}
/></div><h1>MVP Haushaltsordner</h1><p>Der vertraute Haushaltsordner – digital, übersichtlich und für die ganze Familie.</p><div className="trust"><ShieldCheck/> Private Haushalte · geschützte Anmeldung · getrennte Dokumente</div></section><section className="authCard"><h2>{mode==="login"?"Willkommen zurück":"Haushalt anlegen"}</h2><form onSubmit={submit}>{mode==="register"&&<><label>Name</label><input name="name" required/><label>Haushalt</label><input name="householdName" placeholder="Familie Müller"/></>}<label>E-Mail</label><input name="email" type="email" required/><label>Passwort</label><input name="password" type="password" minLength={mode==="register"?12:undefined} maxLength={mode==="register"?128:undefined} required/>{mode==="register"&&<p style={{fontSize:"12px",color:"#496457",lineHeight:1.5}}>Das Passwort muss 12–128 Zeichen enthalten: Großbuchstaben, Kleinbuchstaben, mindestens eine Zahl und ein Sonderzeichen (z. B. !, ?, # oder @).</p>}{err&&<div className={err.startsWith("Registrierung erfolgreich!")?"authSuccess":"authError"} style={err.startsWith("Registrierung erfolgreich!")?{color:"#176534",backgroundColor:"#e8f5e9",padding:"12px",borderRadius:"8px"}:undefined}>{err}</div>}<button className="primary wide">{mode==="login"?"Anmelden":"Kostenlos starten"}</button></form><div style={{ marginTop: "16px" }}>
  <input
    type="email"
    placeholder="E-Mail-Adresse für Bestätigung"
    value={resendEmail}
    onChange={(e) => setResendEmail(e.target.value)}
  />
  <button
    type="button"
    className="authSwitch"
    onClick={resendVerification}
  >
    Bestätigungs-E-Mail erneut senden
  </button>
</div><button className="authSwitch" onClick={()=>setMode(mode==="login"?"register":"login")}>{mode==="login"?"Noch kein Konto? Haushalt anlegen":"Bereits registriert? Anmelden"}</button></section></main>}