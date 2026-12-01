/** Re-mounts on every navigation inside the app shell, giving each page a short fade-in. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-in fade-in duration-300 ease-out">{children}</div>;
}
