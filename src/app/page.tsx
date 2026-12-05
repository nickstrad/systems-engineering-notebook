const engineeringFlows = [
  {
    title: "Study & Reason",
    description: "Discuss a source, examine a mechanism, and synthesize what you learned.",
  },
  {
    title: "Experiment & Validate",
    description: "Define a hypothesis, plan an independent check, and review the evidence.",
  },
  {
    title: "Build & Operate",
    description: "Link a project revision and evaluate it against its acceptance gates.",
  },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-6 py-12 sm:px-12 sm:py-20">
      <header className="border-b border-rule pb-10 sm:pb-14">
        <p className="mb-5 font-mono text-sm text-accent">Platform scaffold</p>
        <h1 className="max-w-3xl font-serif text-5xl leading-[0.95] tracking-tight sm:text-7xl">
          Systems Engineering Lab
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
          A workspace for exploring distributed systems, developing designs, and reviewing
          evidence from experiments and implementations.
        </p>
      </header>
      <ul className="grid gap-px bg-rule sm:grid-cols-3" aria-label="Engineering flows">
        {engineeringFlows.map(({ title, description }) => (
          <li className="bg-paper px-0 py-6 sm:px-6 sm:first:pl-0" key={title}>
            <h2 className="font-serif text-2xl">{title}</h2>
            <p className="mt-2 leading-relaxed text-muted">{description}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
