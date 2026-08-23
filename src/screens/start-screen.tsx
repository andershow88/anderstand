import { StartCard } from "@/components/start-card";
import { usePersona } from "@/app/persona";
import { begruessung } from "@/core/shell/begruessung";
import { PERSONA_STANDARD } from "@/core/persona/persona";

/** Ruhiger Start ohne Sidebar: Begrüßung, Eingabekarte, Plus (docs/03 §2). */
export function StartScreen() {
  const persona = usePersona();
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-8 px-8 py-10">
      <header className="flex flex-col items-center gap-3 text-center">
        {/* Avatar-Platzhalter (Maskottchen folgt später) */}
        <div
          aria-hidden
          className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-lg font-semibold text-primary"
        >
          {(persona.data?.name ?? PERSONA_STANDARD.name).slice(0, 1)}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {begruessung(new Date().getHours())}.
        </h1>
        <p className="text-muted-foreground">
          {persona.data?.begruessung ?? PERSONA_STANDARD.begruessung}
        </p>
      </header>
      <StartCard />
    </section>
  );
}
