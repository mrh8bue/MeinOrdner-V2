# MeinOrdner – Railway Demo (PostgreSQL + persistentes Volume)

**Wichtig:** Dies ist eine Demo-/Testversion, kein produktionsreifes System für sensible Kundenunterlagen. Keine echten personenbezogenen oder Gesundheitsdaten hochladen.

## 1. GitHub

Dieses Projekt **entpacken** und den **Inhalt des Ordners** (nicht die ZIP selbst) in das private GitHub-Repository `meinordner` hochladen. In GitHub `Add file` → `Upload files` nutzen. Darauf achten, dass `package.json`, `app/`, `prisma/` im Wurzelverzeichnis des Repositories liegen. `.env` niemals hochladen.

## 2. Railway

1. `New Project` → `Deploy from GitHub repo` → `meinordner` auswählen.
2. Im selben Railway-Projekt `+ New` → `Database` → `PostgreSQL` hinzufügen.
3. Im MeinOrdner-Service unter `Variables` setzen:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (als **Railway Reference Variable**; ggf. heißt der Datenbank-Service anders)
   - `AUTH_SECRET` = lange, zufällig erzeugte Zeichenfolge mit mindestens 32 Zeichen
   - `DOCUMENT_STORAGE_DIR` = `/data`
4. Beim MeinOrdner-Service unter `Volumes` ein **persistentes Volume** erstellen und auf `/data` mounten. Ohne Volume gehen Uploads bei Neustarts/Deployments verloren.
5. `Settings` → `Networking` → `Generate Domain`; auf erfolgreiche Bereitstellung warten.
6. Erst danach Registrierung mit Testkonto und Test-PDF ausprobieren.

**Achtung:** PostgreSQL und Volumes können Kosten verursachen. Preise im Railway-Dashboard prüfen. Der erste Start führt `prisma db push` aus und legt Tabellen in der leeren Datenbank an. Für spätere produktive Änderungen sind geprüfte Prisma-Migrationen vorzuziehen.

## Lokal (optional)

Lokale PostgreSQL-Datenbank und `.env` mit `DATABASE_URL` und `AUTH_SECRET` nötig. Dann `npm install`, `npm run db:push`, `npm run dev`.

## Noch nicht produktionsreif

Es fehlen u.a. Upload-Dateiprüfung und -größenlimits, Malware-Scanning, Rate-Limiting, E-Mail-Verifikation, Passwort-Reset, MFA, Backup-/Restore-Tests, Mandantenwechsel nach Einladungen, vollständige Rechteverwaltung, persistente freie Seiten/Register sowie DSGVO-/Security-Review. Die Beta darf nicht mit echten sensiblen Dokumenten öffentlich betrieben werden.
