"use client";

// Shown if the whole site fails to render. Reports the error to Sentry.
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ background: "#000", color: "#ededed", fontFamily: "system-ui, sans-serif", padding: "4rem 1.5rem" }}>
        <main style={{ maxWidth: "32rem", margin: "0 auto" }}>
          <h1 style={{ fontSize: "1.5rem" }}>Something went wrong</h1>
          <p style={{ color: "#a1a1aa" }}>We&apos;ve been told about it. Please try again.</p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: "1rem", padding: "0.5rem 0.9rem", borderRadius: "0.5rem", background: "#fff", color: "#000", border: 0 }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
