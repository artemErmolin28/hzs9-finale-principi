import { HeadContent, Link, Outlet, createRootRoute } from "@tanstack/react-router";

export const Route = createRootRoute({ component: Root });

function Root() {
  return (
    <>
      <HeadContent />
      <header className="border-b border-border bg-card">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="font-display text-lg font-extrabold">
            Mentorstvo 2.0
          </Link>
          <div className="flex gap-4 text-sm">
            <Link to="/istrazi" className="hover:text-primary">Istraži</Link>
            <Link to="/anketa" className="hover:text-primary">Anketa</Link>
          </div>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
