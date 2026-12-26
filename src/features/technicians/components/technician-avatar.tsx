/** Stand-in for a picture (pictures are a later phase): the first letter of the name. */
export function TechnicianAvatar({ name, className }: { name: string; className?: string }) {
  const initial = Array.from(name.trim())[0] ?? "؟";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0b2a4a] to-[#04162e] border border-signal/40 text-2xl font-black text-signal shadow-card ring-4 ring-signal-soft ${className ?? "size-16"}`}
    >
      {initial}
    </span>
  );
}
