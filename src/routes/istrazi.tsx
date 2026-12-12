import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/istrazi")({ component: Page });

// shortcut: placeholder screen, fill in when the design for /istrazi arrives
function Page() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-3xl font-bold">Istraži</h1>
      <p className="mt-2 text-muted-foreground">Ekran u izradi.</p>
    </section>
  );
}
