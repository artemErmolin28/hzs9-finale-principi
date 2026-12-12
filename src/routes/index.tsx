import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, EyeOff, GraduationCap, Handshake, Radio, Rocket, Sparkles, Unlock, Users } from "lucide-react";

import { AiLabel, DemoNote, GeoAvatar } from "@/components/m2/bits";
import { btnOutline, btnPrimary } from "@/components/m2/ui";
import { CATEGORIES } from "@/demo/data";
import { cn } from "@/lib/utils";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mentorstvo 2.0 — Uči i predaj bez predrasuda" },
      {
        name: "description",
        content:
          "AI te spaja sa mentorom po znanju, osobinama i energiji. Blind Matching, profil talenata i grupne radionice za srednjoškolce i studente.",
      },
      { property: "og:title", content: "Mentorstvo 2.0 — Uči i predaj bez predrasuda" },
      {
        property: "og:description",
        content: "AI te spaja sa mentorom po znanju, osobinama i energiji — identitet se otkriva tek kad oboje prihvatite.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STEPS = [
  {
    icon: EyeOff,
    title: "Skriven identitet",
    text: "Vidiš samo šifru, znanje i stil rada. Bez imena, škole i fotografije.",
  },
  {
    icon: Handshake,
    title: "Obostrano prihvatanje",
    text: "Ti zatražiš mentorstvo, mentor prihvati signal. Oboje birate po sadržaju.",
  },
  {
    icon: Unlock,
    title: "Otključavanje kontakta",
    text: "Tek tada se otkriva ko je s druge strane i dogovarate prvi termin.",
  },
];

const FEATURES = [
  {
    icon: EyeOff,
    title: "Blind AI Matching",
    text: "Uparivanje po znanju i načinu učenja, a ne po tome iz koje si škole ili grada.",
  },
  {
    icon: Sparkles,
    title: "Skill & Vibe profil",
    text: "Tri kratka pitanja o oblastima, nivou i stilu — i dobijaš profil koji mentori razumeju.",
  },
  {
    icon: Radio,
    title: "Signali",
    text: "Opiši gde si zapeo. Signal ide na tablu mentora koji predaju baš tu oblast.",
  },
  {
    icon: Users,
    title: "AI grupne radionice",
    text: "Četiri do šest učenika sličnog nivoa i stila sa jednim mentorom.",
  },
];

function Index() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
        <div className="lg:col-span-7">
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            Za srednjoškolce i studente
          </p>
          <h1 className="mt-4 text-4xl leading-[1.05] font-extrabold text-balance sm:text-5xl lg:text-6xl">
            Uči i predaj bez predrasuda.{" "}
            <span className="text-steel">AI te spaja po znanju, osobinama i energiji.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Učenik iz Čačka i studentkinja iz Beograda mogu da budu savršen par za učenje. Ovde se to
            vidi pre imena.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link to="/anketa" className={cn(btnPrimary, "px-6 py-3 text-base")}>
              Započni besplatno
              <ArrowRight aria-hidden className="size-5" strokeWidth={2} />
            </Link>
            <Link to="/istrazi" className={cn(btnOutline, "px-6 py-3 text-base")}>
              Pogledaj mentore
            </Link>
          </div>
          <DemoNote className="mt-4">Simulirana registracija — nalog se ne kreira i ništa se ne čuva</DemoNote>
        </div>

        <div className="lg:col-span-5">
          <h2 className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            Kako radi Blind Matching
          </h2>
          <ol className="mt-4 space-y-3">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const dark = i === 1;
              return (
                <li
                  key={s.title}
                  className={cn(
                    "grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-2xl border p-5",
                    dark ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-10 items-center justify-center rounded-xl border",
                      dark ? "border-primary-foreground/30" : "border-border",
                    )}
                  >
                    <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <p className={cn("font-mono text-xs", dark ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      0{i + 1}
                    </p>
                    <h3 className="font-bold">{s.title}</h3>
                    <p className={cn("mt-1 text-sm", dark ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {s.text}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section aria-labelledby="oblasti" className="border-y border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <h2 id="oblasti" className="text-sm font-semibold">
            Osam oblasti talenata
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              return (
                <li key={c.id} className="flex items-center gap-3 bg-card p-4">
                  <Icon aria-hidden className={cn("size-5 shrink-0", c.iconClass)} strokeWidth={1.75} />
                  <div className="min-w-0">
                    <p className="font-display font-bold">{c.label}</p>
                    <p className="truncate text-xs text-muted-foreground">{c.subtags[0]}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section aria-labelledby="sta-dobijas" className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 id="sta-dobijas" className="max-w-md text-3xl font-bold">
            Jedna platforma, četiri načina da napreduješ
          </h2>
          <AiLabel>AI delovi su u prototipu simulirani</AiLabel>
        </div>
        <ul className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <li key={f.title} className="bg-card p-6">
                <Icon aria-hidden className="size-6 text-primary" strokeWidth={1.75} />
                <h3 className="mt-4 font-bold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="dva-moda" className="bg-ink text-ink-foreground">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:py-16 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 id="dva-moda" className="text-3xl font-bold">
              Isti profil, dva moda
            </h2>
            <p className="mt-3 text-sm text-ink-foreground/70">
              Danas učiš fiziku, sutra nekome objašnjavaš Figmu. Prekidač u vrhu stranice menja
              prikaz u jednom kliku.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            {[
              {
                icon: GraduationCap,
                title: "Mod Učenik",
                text: "Filtriraš anonimne mentore, šalješ signal i tražiš mentorstvo.",
                seed: 204,
              },
              {
                icon: Rocket,
                title: "Mod Mentor",
                text: "Verifikuješ znanje, prihvataš signale i zakazuješ grupne radionice.",
                seed: 451,
              },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.title} className="rounded-2xl border border-ink-foreground/20 p-5">
                  <div className="flex items-center justify-between">
                    <Icon aria-hidden className="size-6" strokeWidth={1.75} />
                    <GeoAvatar seed={m.seed} className="size-9" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{m.title}</h3>
                  <p className="mt-1 text-sm text-ink-foreground/70">{m.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-2xl font-bold">Tri pitanja do tvog profila</h2>
            <p className="mt-1 text-sm text-muted-foreground">Anketa traje oko jednog minuta.</p>
          </div>
          <Link to="/anketa" className={cn(btnPrimary, "shrink-0 px-6 py-3 text-base")}>
            Započni besplatno
            <ArrowRight aria-hidden className="size-5" strokeWidth={2} />
          </Link>
        </div>
      </section>
    </>
  );
}
