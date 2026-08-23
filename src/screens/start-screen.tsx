import { StartCard } from "@/components/start-card";
import { begruessung } from "@/core/shell/begruessung";

/** Ruhiger Start ohne Sidebar: Begrüßung, Eingabekarte, Plus (docs/03 §2). */
export function StartScreen() {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-8 px-8 py-10">
      <header className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">
          {begruessung(new Date().getHours())}.
        </h1>
        <p className="text-muted-foreground">Womit kann Bütti helfen?</p>
      </header>
      <StartCard />
    </section>
  );
}
