"use client";

  import { useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";


import {
  Search, Upload, Plus, FileText, StickyNote, Users, ShieldCheck,
  ChevronLeft, ChevronRight, Home, Car, HeartPulse, ReceiptText,
  Landmark, Pencil,  FileCheck2, MoreHorizontal, X, Check, UserPlus
} from "lucide-react";

type Doc = {
  id: number;
  title: string;
  category: string;
  date: string;
  meta: string;
  note?: string;
  ocrText?: string | null;
  ocrPositions?: string[] | null;
  kind?: "document" | "note" | "free";
  blocks?: { id: number; type: "heading" | "text" | "checklist" | "table"; content: string }[];
  fileUrl?: string;
  mimeType?: string;
};




const tabIcons = {
  Home,
  ShieldCheck,
  HeartPulse,
  Car,
  ReceiptText,
  FileCheck2,
  Landmark,
  FileText,
};
type SavedRegister = {
  id: number;
  name: string;
  icon: string;
  accent: string;
  position: number;
};
function mapSavedRegister(register: SavedRegister) {
  return {
    id: register.id,
    name: register.name,
    icon: tabIcons[register.icon as keyof typeof tabIcons] ?? FileText,
    accent: register.accent,
    position: register.position,
  };
}
const initialDocs: Doc[] = [];

export default function HomePage() {
const [tabs, setTabs] = useState<
  ReturnType<typeof mapSavedRegister>[]
>([]);
  const [activeTab, setActiveTab] = useState("Versicherungen");
  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [loaded, setLoaded] = useState(false);
  const [account, setAccount] = useState<any>(null);
  const canManageRegisters = ["OWNER", "ADMIN"].includes(account?.role);
  const [members, setMembers] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("EDITOR");
  const [inviteUrl, setInviteUrl] = useState("");
 const [selectedId, setSelectedId] = useState<number | null>(0);
  const [query, setQuery] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [page, setPage] = useState(1);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [tabOpen, setTabOpen] = useState(false);
  const [tabName, setTabName] = useState("");
  const [tabColor, setTabColor] = useState("#6687a6");
  const [freeOpen, setFreeOpen] = useState(false);
  const [freeTitle, setFreeTitle] = useState("Neues Blatt");
  const [freeBlocks, setFreeBlocks] = useState<{id:number;type:"heading"|"text"|"checklist"|"table";content:string}[]>([{id:1,type:"text",content:""}]);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
  fetch("/api/me")
    .then(r => r.ok ? r.json() : null)
    .then(setAccount);

  fetch("/api/members")
    .then(r => r.ok ? r.json() : [])
    .then(setMembers);

  Promise.all([
    fetch("/api/registers").then(r => {
      if (!r.ok) throw new Error("Register konnten nicht geladen werden.");
      return r.json() as Promise<SavedRegister[]>;
    }),
    fetch("/api/documents").then(r => {
      if (!r.ok) throw new Error("Dokumente konnten nicht geladen werden.");
      return r.json() as Promise<Doc[]>;
    }),
  ])
    .then(([registers, saved]) => {
      setTabs(registers.map(mapSavedRegister));
      setDocs(saved);

      const firstDoc = saved.find(d =>
        registers.some(r => r.name === d.category)
      );

      setSelectedId(firstDoc?.id ?? null);
      setActiveTab(firstDoc?.category ?? registers[0]?.name ?? "");
    })
    .catch(error => {
      setTabs([]);
      setDocs([]);
      setSelectedId(null);
      setActiveTab("");
      console.error(error);
    })
    .finally(() => setLoaded(true));
}, []);
  // Automatische Abmeldung nach 30 Minuten Inaktivität
  useEffect(() => {
    const TIMEOUT = 30 * 60 * 1000;
    let timer: ReturnType<typeof setTimeout>;
    let lastActivity = Date.now();
    let isLoggingOut = false;
   const logout = async () => {
  if (isLoggingOut) return;
  isLoggingOut = true;

  await fetch("/api/auth/logout", { method: "POST" });
  window.location.replace("/login");
  };

   const resetTimer = () => {
  if (Date.now() - lastActivity >= TIMEOUT) {
    void logout();
    return;
  }

  lastActivity = Date.now();
  clearTimeout(timer);
  timer = setTimeout(logout, TIMEOUT);
};
    const checkInactivity = () => {
     if (Date.now() - lastActivity >= TIMEOUT) {
    void logout();
     }
  };
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
const checkWhenVisible = () => {
  if (document.visibilityState === "visible") {
    checkInactivity();
  }
};

document.addEventListener("visibilitychange", checkWhenVisible);
window.addEventListener("focus", checkInactivity);
    events.forEach(event =>
      window.addEventListener(event, resetTimer)
    );

    resetTimer();

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
      window.removeEventListener("focus", checkInactivity);
      events.forEach(event =>
        window.removeEventListener(event, resetTimer)
      );
    };
  }, []);
  const visible = useMemo(() => {
  const search = query.trim().toLowerCase();

  return docs.filter(d =>
    (search !== "" || d.category === activeTab) &&
    (
  d.title.toLowerCase().includes(search) ||
  (d.ocrText || "").toLowerCase().includes(search)
)
  );
}, [docs, activeTab, query]);

  const selected = docs.find(d => d.id === selectedId) || visible[0];
useEffect(() => {
  if (!selected?.fileUrl || !selected.mimeType?.includes("pdf")) return;

  console.log("PDF.js vorbereitet für:", selected.fileUrl);
  console.log("PDF-Zeichenfläche vorhanden:", Boolean(pdfCanvasRef.current));
  const canvas = pdfCanvasRef.current;
  if (!canvas) return;

const loadingTask = pdfjsLib.getDocument({ url: selected.fileUrl });

loadingTask.promise
  .then(async pdf => {
  console.log("PDF.js: Seitenanzahl:", pdf.numPages);

  const pdfPage = await pdf.getPage(page);
  const viewport = pdfPage.getViewport({ scale: 1.5 });
  canvas.width = Math.ceil(viewport.width);
canvas.height = Math.ceil(viewport.height);
const context = canvas.getContext("2d");
if (!context) return;
await pdfPage.render({
  canvas,
  canvasContext: context,
  viewport,
}).promise;
console.log("OCR-Positionen:", selected.ocrPositions);
console.log("OCR-Daten aktuelle Seite:", selected.ocrPositions?.[page - 1]?.slice(0, 200));
const ocrRows = (selected.ocrPositions?.[page - 1] || "").split("\n");
console.log("OCR-Seitengröße:", ocrRows[0]?.split("\t").slice(6, 10));
console.log("Anzahl OCR-Zeilen:", ocrRows.length);
const ocrWords = ocrRows.filter(row => row.split("\t")[0] === "5");
console.log("Anzahl erkannter Wörter:", ocrWords.length);
console.log("Erstes erkanntes Wort:", ocrWords[0]?.split("\t")[11]);
console.log("Aktueller Suchbegriff:", query);
const searchTerms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
const words = ocrWords.map(row => row.split("\t")[11]?.toLowerCase() || "");

const matchingWords = ocrWords.filter((row, index) => {
  if (searchTerms.length === 0) return false;

  return searchTerms.some((_, position) => {
    const start = index - position;
    if (start < 0) return false;

    return searchTerms.every((term, offset) =>
      words[start + offset]?.includes(term)
    );
  });
});
console.log("Anzahl passender Suchwörter:", matchingWords.length);
context.fillStyle = "rgba(255, 235, 0, 0.35)";
const pageData = ocrRows[0]?.split("\t") || [];
const ocrWidth = Number(pageData[8]);
const ocrHeight = Number(pageData[9]);

const scaleX = canvas.width / (ocrWidth || 1191);
const scaleY = canvas.height / (ocrHeight || 1684);
matchingWords.forEach(row => {
    const  columns = row.split("\t");
    const left = Number(columns[6]);
    const top = Number(columns[7]);
    const width = Number(columns[8]);
    const height = Number(columns[9]);
    console.log("Wortposition:", left, top, width, height);
    context.fillRect(left * scaleX, top * scaleY, width * scaleX, height * scaleY);
});

  console.log("PDF-Seite vorbereitet:", viewport.width, viewport.height);
})
  .catch(error => {
    console.error("PDF.js-Ladefehler:", error);
  });

return () => {
  void loadingTask.destroy();
};
}, [selected?.fileUrl, selected?.mimeType, page, query]);


 function chooseTab(name: string) {
  setActiveTab(name);
  const first = docs.find(d => d.category === name);
  setSelectedId(first?.id ?? null);
  setPage(1);
}

  function addNote() {
    if (account?.role === "VIEWER") return;
    if (!noteText.trim()) return;
    const id = Date.now();
    const d: Doc = {
      id, title: noteText.split("\n")[0].slice(0, 44) || "Neue Notiz",
      category: activeTab, date: new Date().toLocaleDateString("de-DE"),
      meta: "Notizblatt", note: noteText, kind: "note"
    };
    setDocs(v => [d, ...v]);
    setSelectedId(id);
    setNoteText("");
    setNoteOpen(false);
  }

  function openEdit() {
    if (!selected) return;
    setEditTitle(selected.title);
    setEditCategory(selected.category);
    setEditBody(selected.note || "");
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!selected || !editTitle.trim()) return;
const updated: Doc = {...selected,title:editTitle.trim(),note:editBody,kind:selected.kind};
  const res = await fetch(`/api/documents/${selected.id}`, {
    method: "PATCH",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(updated)
  });

  if (!res.ok) {
    alert("Änderung konnte nicht gespeichert werden.");
    return;
  }


setDocs(v => v.map(d => d.id === selected.id ? updated : d));
setEditOpen(false);
alert("✓ Dokument erfolgreich gespeichert!");
  }
async function saveTab() {
  if (!["OWNER", "ADMIN"].includes(account?.role)) return;

  const clean = tabName.trim();
  if (!clean) return;

  const old = activeTab;
  const tab = tabs.find(t => t.name === old);

  if (!tab?.id) {
    alert("Register wurde nicht gefunden.");
    return;
  }

  try {
    const response = await fetch(`/api/registers/${tab.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: clean,
        accent: tabColor,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      alert(error.error || "Register konnte nicht geändert werden.");
      return;
    }

    const saved: SavedRegister = await response.json();

    setTabs(v => v.map(t =>
      t.id === saved.id ? mapSavedRegister(saved) : t
    ));

    setDocs(v => v.map(d =>
      d.category === old ? {...d, category: saved.name} : d
    ));

    setActiveTab(saved.name);
    setTabOpen(false);

    const membersResponse = await fetch("/api/members");
    if (membersResponse.ok) {
      setMembers(await membersResponse.json());
    }
  } catch {
    alert("Registeränderung oder Aktualisierung fehlgeschlagen.");
  }
}

async function addTab() {
  if (!["OWNER", "ADMIN"].includes(account?.role)) return;

  let number = tabs.length + 1;
  while (tabs.some(t => t.name === `Register ${number}`)) {
    number++;
  }

  const name = `Register ${number}`;

  try {
    const response = await fetch("/api/registers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });

    if (!response.ok) {
      const error = await response.json();
      alert(error.error || "Register konnte nicht erstellt werden.");
      return;
    }

    const saved: SavedRegister = await response.json();
    const tab = mapSavedRegister(saved);

    setTabs(v => [...v, tab]);
    setActiveTab(tab.name);
    setTabName(tab.name);
    setTabColor(tab.accent);
    setTabOpen(true);
  } catch {
    alert("Register konnte nicht gespeichert werden.");
  }
}

 async function moveTab(dir: number) {
  if (!["OWNER", "ADMIN"].includes(account?.role)) return;

  const a = [...tabs];
  const i = a.findIndex(t => t.name === activeTab);
  const j = i + dir;

  if (i < 0 || j < 0 || j >= a.length) return;

  [a[i], a[j]] = [a[j], a[i]];

  if (a.some(t => !t.id)) {
    alert("Register-ID fehlt.");
    return;
  }

  try {
    const response = await fetch("/api/registers/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ids: a.map(t => t.id),
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      alert(error.error || "Reihenfolge konnte nicht gespeichert werden.");
      return;
    }

    setTabs(a.map((t, position) => ({
      ...t,
      position,
    })));
  } catch {
    alert("Registerreihenfolge konnte nicht gespeichert werden.");
  }
}
async function deleteTab() {
  if (!["OWNER", "ADMIN"].includes(account?.role)) return;

  if (tabs.length <= 1) return;

  const idx = tabs.findIndex(t => t.name === activeTab);
  const tab = tabs[idx];

  if (!tab?.id) return;

  if (docs.some(d => d.category === tab.name)) {
    alert("Dieses Register enthält noch Dokumente und kann nicht gelöscht werden.");
    return;
  }

  if (!confirm(`Register "${tab.name}" wirklich löschen?`)) {
    return;
  }

  try {
    const response = await fetch(`/api/registers/${tab.id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const error = await response.json();
      alert(error.error || "Register konnte nicht gelöscht werden.");
      return;
    }

    const next = tabs[idx === 0 ? 1 : idx - 1]?.name ?? "";

    setTabs(v => v.filter(t => t.id !== tab.id));
    setActiveTab(next);
    setSelectedId(null);
    setTabOpen(false);

    const membersResponse = await fetch("/api/members");
    if (membersResponse.ok) {
      setMembers(await membersResponse.json());
    }
  } catch {
    alert("Registerlöschung oder Aktualisierung fehlgeschlagen.");
  }
}

  function addBlock(type:"heading"|"text"|"checklist"|"table") {
    setFreeBlocks(v=>[...v,{id:Date.now(),type,content:type==="table"?"Spalte 1 | Spalte 2\\nWert A | Wert B":""}]);
  }

  function saveFreePage() {
    const id=Date.now();
    const d:Doc={id,title:freeTitle.trim()||"Neues Blatt",category:activeTab,date:new Date().toLocaleDateString("de-DE"),meta:"Freies Blatt",kind:"free",blocks:freeBlocks};
    setDocs(v=>[d,...v]); setSelectedId(id); setFreeTitle("Neues Blatt"); setFreeBlocks([{id:1,type:"text",content:""}]); setFreeOpen(false);
  }

  async function handleFile(file?: File) {
    if (!file) return;
    const form=new FormData();
    form.append("file",file);
    form.append("category",activeTab);
    const res=await fetch("/api/documents",{method:"POST",body:form});
    if(!res.ok){ alert("Upload fehlgeschlagen."); return; }
    const d:Doc=await res.json();
    setDocs(v=>[d,...v]);
    setSelectedId(d.id);
    setPage(1);
    setUploadOpen(false);
  }

  async function deleteSelected() {
    if(!selected) return;
    if(!confirm(`„${selected.title}“ wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.`)) return;
    const isSaved = selected.id>0 && selected.id<1000000000000;
    if(isSaved) {
      const res=await fetch(`/api/documents/${selected.id}`,{method:"DELETE"});
      if(!res.ok){alert("Löschen fehlgeschlagen.");return;}
    }
    const remaining=docs.filter(d=>d.id!==selected.id);
    setDocs(remaining);
    const next=remaining.find(d=>d.category===activeTab) || remaining[0];
    if(next){setSelectedId(next.id);setActiveTab(next.category);}
  }

  return (
    <main>
      <header className="topbar">
        <div className="brand">
          <div className="brandMark"><span /></div>
          <div><b>MeinOrdner</b><small>{account?.household?.name || "Mein Haushalt"}</small></div>
        </div>
        <div className="search">
  <Search size={18}/>
  <input
    value={query}
    onChange={e=>setQuery(e.target.value)}
    placeholder="Dokumente durchsuchen …"
  />
  {query.trim() !== "" && (
    <span className="searchCount">
      {visible.length} Treffer
    </span>
  )}
  {query !== "" && (
  <button
    type="button"
    className="searchClear"
    title="Suche leeren"
    aria-label="Suche leeren"
    onClick={() => setQuery("")}
  >
    ×
  </button>
)}
  <kbd>⌘ K</kbd>
</div>
        <div className="topActions">
         <button className="ghost" onClick={()=>setMembersOpen(true)}><Users size={18}/> Benutzer verwalten · {members.length} Mitglieder</button>
          <button className="avatar" title="Abmelden" onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"});location.href="/login"}}>{account?.user?.name?.slice(0,2).toUpperCase() || "MO"}</button>
        </div>
      </header>

      <section className="workspace">
        <aside className="leftRail">
          {account?.role !== "VIEWER" && (
  <button className="primary" onClick={()=>setUploadOpen(true)}>
    <Upload size={17}/> Dokument hochladen
  </button>
)}
          {account?.role !== "VIEWER" && (
  <button className="secondary" onClick={()=>setFreeOpen(true)}>
    <Plus size={17}/> Neues Blatt
  </button>
)}
     <div className="railLabel rowLabel">
  <span>IN DIESEM REGISTER:</span>
  {canManageRegisters && (
    <button onClick={() => {
      const t = tabs.find(x => x.name === activeTab);
      setTabName(activeTab);
      setTabColor(t?.accent || "#6687a6");
      setTabOpen(true);
    }}>
      <Pencil size={14} />Register bearbeiten
    </button>
  )}
</div>
          <div className="docList">
            {visible.length === 0 && <div className="empty">Noch keine Dokumente.</div>}
            {visible.map(d => (
             
<button key={d.id} onClick={() => {
  setSelectedId(d.id);
  setActiveTab(d.category);
  setPage(1);
}} className={"docRow "+(selected?.id===d.id?"active":"")}>

                <span className="docIcon">{d.kind==="note"?<StickyNote size={17}/>:<FileText size={17}/>}</span>
                <span>
  <b>{d.title}</b>
  <small>{d.date} · {d.meta}</small>
  <small className="docType">
    {d.kind === "note"
      ? "Notiz"
      : d.mimeType?.includes("pdf")
      ? "PDF"
      : d.mimeType?.startsWith("image/")
      ? "Bild"
      : "Dokument"}
  </small>
</span>
                <MoreHorizontal size={16}/>
              </button>
            ))}
          </div>
          <div className="secure"><ShieldCheck size={17}/><span><b>Privater Haushalt</b><small>Daten logisch vom Mandanten getrennt</small></span></div>
        </aside>

        <section className="binderArea">
          <div className="binder">
            <div className="binderSpine"><div className="ring r1"/><div className="ring r2"/><div className="ring r3"/></div>
            <div className="paper">
              {selected ? <>
                <div className="paperHead">
  <div>
    <span className="eyebrow">{selected.category}</span>
    <h1>{selected.title}</h1>
    <p>{selected.date} · {selected.meta}</p>
  </div>

  <div className="paperTools">
    {account?.role !== "VIEWER" && (
      <>
        <button className="editBtn" onClick={openEdit}>Bearbeiten</button>
        <button className="deleteDocBtn" onClick={deleteSelected}>Löschen</button>
      </>
    )}
    <button className="iconBtn"><MoreHorizontal /></button>
  </div>
</div>

<div className="documentPreview">
                  {selected.kind === "note" ? (
                    <div className="notePage"><StickyNote size={30}/><h2>Notiz</h2><p>{selected.note}</p></div>
                  ) : selected.kind === "free" ? (
                    <div className="freePage">
                      {(selected.blocks || []).map(b => b.type === "heading" ? <h2 key={b.id}>{b.content || "Überschrift"}</h2> :
                        b.type === "checklist" ? <div key={b.id} className="checkView">{b.content.split("\n").filter(Boolean).map((x,i)=><label key={i}><input type="checkbox"/> {x}</label>)}</div> :
                        b.type === "table" ? <div key={b.id} className="tableView">{b.content.split("\n").filter(Boolean).map((row,i)=><div key={i}>{row.split("|").map((cell,j)=><span key={j}>{cell}</span>)}</div>)}</div> :
                        <p key={b.id}>{b.content}</p>)}
                    </div>
                  ) : selected.fileUrl ? (
                    <div className="uploadedPreview">
                      {selected.mimeType?.includes("pdf") ? (
<>

  <canvas ref={pdfCanvasRef} style={{ display: "block", maxWidth: "100%" }} />
</>
                      ) : selected.mimeType?.startsWith("image/") ? (
                        <img src={selected.fileUrl} alt={selected.title}/>
                      ) : (
                        <div className="unsupported"><FileText size={36}/><b>Für diesen Dateityp ist keine Vorschau verfügbar.</b></div>
                      )}
                    </div>
                  ) : (
                    <div className="fakePdf">
                      <div className="pdfLogo">DOKUMENT</div>
                      <h2>{selected.title}</h2>
                      <div className="line w90"/><div className="line w75"/><div className="line w84"/>
                      <div className="box"><b>Dokumenteninformationen</b><span>Ablage: {selected.category}</span><span>Datum: {selected.date}</span><span>Status: Demo-Dokument</span></div>
                      {selected.note && <div className="editableMemo"><b>Eigene Notizen</b><p>{selected.note}</p></div>}
                      <div className="line w88"/><div className="line w68"/><div className="line w78"/>
                    </div>
                  )}
                </div>
                <div className="pageFooter">
                  <button onClick={()=>setPage(Math.max(1,page-1))}><ChevronLeft size={18}/></button>
                  <span>{selected.fileUrl && selected.mimeType?.includes("pdf") ? `PDF · Seite ${page}` : `Seite ${page} von ${(selected.kind==="note" || selected.kind==="free") ? 1 : 6}`}</span>
                  <button onClick={()=>setPage(Math.min((selected.kind==="note" || selected.kind==="free")?1:6,page+1))}><ChevronRight size={18}/></button>
                  {account?.role !== "VIEWER" && (
  <button className="noteAction" onClick={()=>setNoteOpen(true)}>
    <StickyNote size={17}/> Notiz hinzufügen
  </button>
)}
                </div>
              </> : <div className="emptyPage"><FileText size={36}/><h2>Dieses Register ist leer</h2><p>Laden Sie ein Dokument hoch oder erstellen Sie ein neues Blatt.</p></div>}
            </div>
            <nav className="tabs">
              {tabs.map(({name,icon:Icon,accent})=>(
                <button key={name} onClick={()=>chooseTab(name)} className={activeTab===name?"active":""} style={{"--accent":accent} as React.CSSProperties}>
                  <Icon size={17}/><span>{name}</span>
                </button>
              ))}
            {canManageRegisters && (
            <button className="addTab" onClick={addTab}>
            <Plus size={17}/>
            <span>Register</span>
            </button>
            )}
            </nav>
          </div>
        </section>
      </section>

      {freeOpen && <Modal title="Freies Blatt gestalten" onClose={()=>setFreeOpen(false)}>
        <label className="fieldLabel">Titel</label>
        <input className="textField" value={freeTitle} onChange={e=>setFreeTitle(e.target.value)}/>
        <div className="blockToolbar">
          <button onClick={()=>addBlock("heading")}>+ Überschrift</button><button onClick={()=>addBlock("text")}>+ Text</button>
          <button onClick={()=>addBlock("checklist")}>+ Checkliste</button><button onClick={()=>addBlock("table")}>+ Tabelle</button>
        </div>
        <div className="blockEditor">
          {freeBlocks.map((b,i)=><div className="blockEdit" key={b.id}>
            <span>{b.type==="heading"?"Überschrift":b.type==="text"?"Text":b.type==="checklist"?"Checkliste":"Tabelle"}</span>
            <textarea value={b.content} onChange={e=>setFreeBlocks(v=>v.map(x=>x.id===b.id?{...x,content:e.target.value}:x))}
              placeholder={b.type==="checklist"?"Ein Punkt pro Zeile":b.type==="table"?"Zellen mit | trennen, neue Zeile = Tabellenzeile":"Inhalt eingeben …"}/>
            <button className="removeBlock" onClick={()=>setFreeBlocks(v=>v.filter(x=>x.id!==b.id))}>Entfernen</button>
          </div>)}
        </div>
        <button className="primary wide" onClick={saveFreePage}><Check size={17}/> Blatt einheften</button>
      </Modal>}

      {tabOpen && <Modal title="Register bearbeiten" onClose={()=>setTabOpen(false)}>
        <label className="fieldLabel">Registerbezeichnung</label>
        <input className="textField" value={tabName} onChange={e=>setTabName(e.target.value)}/>
        <label className="fieldLabel">Registerfarbe</label>
        <input className="colorField" type="color" value={tabColor} onChange={e=>setTabColor(e.target.value)}/>
        {account?.role !== "VIEWER" && (
  <div className="tabActions">
   {canManageRegisters && (
  <>
    <button className="secondary" onClick={()=>moveTab(-1)}>
      ← Nach oben
    </button>
    <button className="secondary" onClick={()=>moveTab(1)}>
      Nach unten →
    </button>
  </>
)}
  </div>
)}
     {canManageRegisters && (
  <button className="primary wide" onClick={saveTab}>
    <Check size={17}/> Register speichern
  </button>
)}
   {canManageRegisters && (
  <button
    className="danger wide"
    onClick={deleteTab}
  >
    Register löschen
  </button>
)}
      </Modal>}

      {uploadOpen && <Modal title="Dokument einheften" onClose={()=>setUploadOpen(false)}>
        <div className="drop" onClick={()=>fileRef.current?.click()}>
          <Upload size={30}/><b>Datei auswählen oder hier ablegen</b>
          <span>PDF, JPG oder PNG · Ablage in „{activeTab}“</span>
          <input ref={fileRef} type="file" accept=".pdf,image/*" hidden onChange={e=>handleFile(e.target.files?.[0])}/>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={e=>handleFile(e.target.files?.[0])}/>
        </div>
        <button
  type="button"
  className="secondary wide"
  onClick={() => cameraRef.current?.click()}
>
  📷 Foto aufnehmen
</button>
        <p className="hint">Im Produktivsystem folgt hier OCR mit automatischem Vorschlag für Register, Dokumenttyp und Metadaten.</p>
      </Modal>}

      {noteOpen && <Modal title="Neues Blatt" onClose={()=>setNoteOpen(false)}>
        <textarea autoFocus value={noteText} onChange={e=>setNoteText(e.target.value)} placeholder="Notiz eingeben …"/>
        <button className="primary wide" onClick={addNote}><Check size={17}/> In „{activeTab}“ einheften</button>
      </Modal>}

      {editOpen && selected && <Modal title="Seite bearbeiten" onClose={()=>setEditOpen(false)}>
        <label className="fieldLabel">Seitentitel</label>
        <input className="textField" value={editTitle} onChange={e=>setEditTitle(e.target.value)} />
       <label className="fieldLabel">Register auswählen</label>
<select
  className="textField"
  value={editCategory}
  onChange={e => setEditCategory(e.target.value)}
>
  {tabs.map(t => (
    <option key={t.name} value={t.name}>
      {t.name}
    </option>
  ))}
</select>
        <label className="fieldLabel">Notizen / Seiteninhalt</label>
        <textarea autoFocus value={editBody} onChange={e=>setEditBody(e.target.value)} placeholder="Text, Hinweise oder Notizen zu dieser Seite …"/>
        <button className="primary wide" onClick={saveEdit}><Check size={17}/> Änderungen speichern</button>
      </Modal>}

      {membersOpen && <Modal title="Haushalt & Zugriffe" onClose={()=>setMembersOpen(false)}>
        {members.map(m => (
  <div className="member" key={m.id}>
    <span className="avatar sm">{m.name.slice(0,2).toUpperCase()}</span>
    <span><b>{m.name}</b><small>{m.email}</small></span>

    {["OWNER", "ADMIN"].includes(account?.role) &&
     ["EDITOR", "VIEWER"].includes(m.role) ? (
      <select
        className="textField"
        aria-label={`Berechtigung für ${m.name}`}
        value={m.role}
        onChange={async e => {
          const role = e.target.value;
          const res = await fetch("/api/members", {
            method: "PATCH",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({memberId: m.id, role})
          });
          if (res.ok) {
            setMembers(old => old.map(x => x.id === m.id ? {...x, role} : x));
          } else {
            alert("Berechtigung konnte nicht geändert werden.");
          }
        }}
      >
        <option value="VIEWER">Lesend</option>
        <option value="EDITOR">Schreibend</option>
      </select>
        ) : (
      <span className="badge">{m.role}</span>
    )}

    {account?.role === "OWNER" && m.role !== "OWNER" && (
      <button
        className="danger"
  style={{ width: "max-content", minWidth: "max-content", whiteSpace: "nowrap", padding: "8px 14px", boxSizing: "border-box" }}
        onClick={async () => {
          if (!window.confirm(`Zugang für ${m.name} wirklich entziehen?`)) return;

          const res = await fetch("/api/members", {
            method: "DELETE",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({memberId: m.id})
          });

          if (res.ok) {
            setMembers(old => old.filter(x => x.id !== m.id));
          } else {
            alert("Der Zugang konnte nicht entzogen werden.");
          }
        }}
      >
        Zugang entziehen
      </button>
    )}
  </div>
))}
        {["OWNER","ADMIN"].includes(account?.role) && <div className="inviteBox"><label className="fieldLabel">Person einladen</label><div className="inviteRow" style={{flexDirection:"column",alignItems:"stretch"}}>
  <select
    className="textField"
    value={inviteRole}
    onChange={e => setInviteRole(e.target.value)}
    aria-label="Berechtigung"
  >
    <option value="EDITOR">Schreibend</option>
    <option value="VIEWER">Lesend</option>
  </select>
  <input className="textField" type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="name@beispiel.de"/><button className="primary" onClick={async()=>{const r=await fetch("/api/invites",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:inviteEmail,role:inviteRole})});const d=await r.json();if(r.ok)setInviteUrl(location.origin+d.inviteUrl)}}>Einladen</button></div>{inviteUrl&&<div className="inviteLink">Einladungslink: <input value={inviteUrl} readOnly/></div>}</div>}
      </Modal>}
    </main>
  );
}

function Modal({title,onClose,children}:{title:string,onClose:()=>void,children:React.ReactNode}) {
  return <div className="modalBackdrop" onMouseDown={onClose}>
    <div className="modal" onMouseDown={e=>e.stopPropagation()}>
      <div className="modalHead"><h2>{title}</h2><button className="iconBtn" onClick={onClose}><X/></button></div>
      {children}
    </div>
  </div>
}
