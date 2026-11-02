"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [message, setMessage] = useState("E-Mail-Adresse wird bestätigt ...");

  useEffect(() => {
    if (!token) {
      setMessage("Der Bestätigungslink ist unvollständig.");
      return;
    }

    async function verify() {
      try {
        const response = await fetch("/api/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });

        const result = await response.json();

        setMessage(
          response.ok
            ? "Deine E-Mail-Adresse wurde bestätigt. Du kannst dich jetzt anmelden."
            : result.error || "Die Bestätigung ist fehlgeschlagen."
        );
      } catch {
        setMessage("Die Verbindung zum Server ist fehlgeschlagen.");
      }
    }

    verify();
  }, [token]);

  return (
    <main style={{ padding: 32 }}>
      <h1>E-Mail-Adresse bestätigen</h1>
      <p>{message}</p>
      <a href="/">Zum Haushaltsordner</a>
    </main>
  );
}
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<p>E-Mail-Adresse wird bestätigt ...</p>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
