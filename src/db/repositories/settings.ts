import { eq } from "drizzle-orm";
import type { AppDb } from "../client";
import { settings } from "../schema";

/** Bekannte Schlüssel der settings-Tabelle (Namensraum.punkt). */
export const SETTING_KEYS = {
  theme: "darstellung.theme",
} as const;

/** Key/Value-Einstellungen (docs/02 §4 `settings`). */
export class SettingsRepository {
  constructor(
    private readonly db: AppDb,
    private readonly jetzt: () => Date = () => new Date(),
  ) {}

  async get(key: string): Promise<string | null> {
    const zeile = await this.db
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, key))
      .get();
    return zeile?.value ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    const updatedAt = this.jetzt();
    await this.db
      .insert(settings)
      .values({ key, value, updatedAt })
      .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt } });
  }

  async getAll(): Promise<Record<string, string>> {
    const zeilen = await this.db.select().from(settings);
    return Object.fromEntries(zeilen.map((z) => [z.key, z.value]));
  }

  async remove(key: string): Promise<void> {
    await this.db.delete(settings).where(eq(settings.key, key));
  }
}
