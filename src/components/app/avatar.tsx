/** Illustrated person avatar (no photos of real people). Each demo account has its own palette and hair. */
const LOOKS = [
  { skin: "#f6d2b4", shade: "#d9825a", hair: "#3b2a22", shirt: "#5b4bd8", style: "short" },
  { skin: "#e9b98f", shade: "#b9714c", hair: "#1f1a17", shirt: "#c2502c", style: "long" },
  { skin: "#d9a57c", shade: "#9a5a3a", hair: "#2a1f1a", shirt: "#1d8a5a", style: "crop" },
] as const;
const BY_ID: Record<string, number> = { usr_analyst: 0, usr_ops: 1, usr_finance: 2 };

export function Avatar({ seed }: { seed: string }) {
  const n = BY_ID[seed] ?? [...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % LOOKS.length;
  const { skin, shade, hair, shirt, style } = LOOKS[n];
  return (
    <svg viewBox="0 0 40 40" className="size-full" aria-hidden>
      <rect width="40" height="40" fill={shade} opacity="0.3" />
      {style === "long" && <path d="M10.5 18c0-6.5 4-10.5 9.5-10.5S29.5 11.5 29.5 18v11h-19z" fill={hair} />}
      <path d="M6 40c1.5-8 7-12 14-12s12.5 4 14 12z" fill={shirt} />
      <rect x="16.5" y="21" width="7" height="8" rx="3" fill={shade} />
      <circle cx="20" cy="16.5" r="7.5" fill={skin} />
      {style === "short" && <path d="M12.3 16c-.4-5.6 3.2-9 7.9-9 4.6 0 8.1 3.1 7.6 8.6-1.3-2.4-3.7-3.6-7.7-3.6-3.7 0-6.4 1.3-7.8 4z" fill={hair} />}
      {style === "long" && <path d="M12.4 15.5c.6-4.8 3.6-7.6 7.8-7.6 4.5 0 7.4 2.9 7.6 7.3-2.6-.6-5.8-2.3-7.2-4.4-1.5 2.4-4.6 4-8.2 4.7z" fill={hair} />}
      {style === "crop" && <path d="M12.6 14.6c.7-4.4 3.6-6.8 7.4-6.8 3.9 0 6.8 2.4 7.4 6.8-2.2-1.6-4.7-2.3-7.4-2.3s-5.2.7-7.4 2.3z" fill={hair} />}
    </svg>
  );
}
