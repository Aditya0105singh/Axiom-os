"use client";

/** Last-resort boundary when the root layout itself fails. No app styles load here, so it is styled inline. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f6f6f3", color: "#1a1a1a" }}>
        <main role="alert" style={{ maxWidth: 420, margin: "18vh auto 0", padding: 24, textAlign: "center" }}>
          <p style={{ fontWeight: 700, letterSpacing: "0.08em" }}>AXIOM</p>
          <h1 style={{ fontSize: 18, margin: "16px 0 6px" }}>AXIOM couldn&apos;t start</h1>
          <p style={{ fontSize: 14, color: "#555", margin: 0 }}>
            The server hit an error before any page could load. Nothing was changed. Try again in a moment.
          </p>
          {error.digest && <p style={{ fontFamily: "monospace", fontSize: 11, color: "#777" }}>ref {error.digest}</p>}
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 16, height: 32, padding: "0 14px", borderRadius: 8, border: 0, background: "#1a1a1a", color: "#fff", fontSize: 14, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
