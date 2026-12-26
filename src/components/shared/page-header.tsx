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
      <div aria-hidden="true" className="animate-aurora pointer-events-none absolute -top-20 start-1/3 size-64 rounded-full bg-violet/15 blur-3xl" />
      <Container className="animate-rise relative py-12 sm:py-16">
        {eyebrow && (
          <p className="card-glass mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 text-sm font-extrabold text-cyan-200">
            {eyebrow}
          </p>
        )}
        <h1 className="text-title text-signal-gradient">{title}</h1>
        <p className="mt-3 max-w-2xl text-lg text-muted-foreground">{description}</p>
      </Container>
    </div>
  );
}
