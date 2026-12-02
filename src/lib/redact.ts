/** Exports leave the app: mask contact details that may appear in free-text event detail. */
export const redact = (s: string | null) =>
  s == null ? s : s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]").replace(/(?<!\d)(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, "[phone]");
