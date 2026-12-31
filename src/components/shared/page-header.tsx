import { Container } from "@/components/layout/container";

/** Dark signal band shared by inner pages. */
export function PageHeader({
  title,
  description,
  eyebrow,
}: {
  title: string;
  description: string;
  eyebrow?: string;
}) {
  return (
    <div className="theme-dark bg-signal-arcs relative overflow-hidden text-foreground">
      <div aria-hidden="true" className="bg-orbit-grid pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="bg-stars animate-arc-pulse pointer-events-none absolute inset-0 opacity-50" />
      <div aria-hidden="true" className="animate-orbit pointer-events-none absolute -top-24 -end-24 size-72 rounded-full border border-dashed border-cyan-300/25" />
      <div aria-hidden="true" className="animate-orbit-reverse pointer-events-none absolute -bottom-32 -start-16 size-80 rounded-full border border-violet/15" />
      <div aria-hidden="true" className="pointer-events-none absolute -top-20 start-1/3 size-64 rounded-full bg-[radial-gradient(closest-side,rgb(59_130_246/0.22),transparent)]" />
      <Container className="animate-rise relative py-8 sm:py-14">
        {eyebrow && (
          <p className="card-glass mb-2.5 inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-[13px] font-extrabold text-cyan-200">
            {eyebrow}
          </p>
        )}
        <h1 className="text-title text-signal-gradient">{title}</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed sm:mt-3 sm:text-lg text-muted-foreground">{description}</p>
      </Container>
    </div>
  );
}
