import Image from "next/image";

/** The technician's photo when there is one; otherwise the first letter of the name. */
export function TechnicianAvatar({
  name,
  photoUrl,
  className,
}: {
  name: string;
  photoUrl?: string | null;
  className?: string;
}) {
  const size = className ?? "size-16";
  if (photoUrl) {
    return (
      <span
        className={`relative block shrink-0 overflow-hidden rounded-full border border-signal/40 shadow-card ring-4 ring-signal-soft ${size}`}
      >
        <Image src={photoUrl} alt={`صورة ${name}`} fill unoptimized sizes="80px" className="object-cover" />
      </span>
    );
  }
  const initial = Array.from(name.trim())[0] ?? "؟";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0b2a4a] to-[#04162e] border border-signal/40 text-2xl font-black text-signal shadow-card ring-4 ring-signal-soft ${size}`}
    >
      {initial}
    </span>
  );
}
