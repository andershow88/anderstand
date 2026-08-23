// System (7.2): Backup/Restore, Protokoll, Aufräumen, Update-Prüfung.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveRestoreIcon,
  BrushCleaningIcon,
  DatabaseBackupIcon,
  Loader2Icon,
  RefreshCwIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { requestLogRepository } from "@/app/ki";
import { oeffneImBrowser } from "@/lib/browser";
import { istNeuereVersion } from "@/core/system/version";
import {
  backupErstellen,
  protokollAufraeumen,
  restoreEinspielen,
  updatePruefen,
  verwaisteDateienLoeschen,
  type UpdateInfo,
} from "@/app/system";

export function SystemScreen() {
  const queryClient = useQueryClient();
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [restoreDialog, setRestoreDialog] = useState(false);
  const [retentionTage, setRetentionTage] = useState("90");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const protokoll = useQuery({
    queryKey: ["system", "protokoll"],
    queryFn: () => requestLogRepository().letzte(50),
  });

  async function lauf(arbeit: () => Promise<void>) {
    setBeschaeftigt(true);
    try {
      await arbeit();
    } catch (fehler) {
      toast.error(fehler instanceof Error ? fehler.message : "Aktion fehlgeschlagen.");
    } finally {
      setBeschaeftigt(false);
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
        <h1 className="text-xl font-semibold tracking-tight">System</h1>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <DatabaseBackupIcon className="size-4" /> Backup &amp; Wiederherstellen
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Das Backup sichert die Datenbank (Verläufe, Wissensbasis, Einstellungen – Keys bleiben
              im macOS-Schlüsselbund). Anhänge und Musik liegen zusätzlich im Datenordner unter
              files/.
            </p>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button
              disabled={beschaeftigt}
              onClick={() =>
                void lauf(async () => {
                  if (await backupErstellen()) toast.success("Backup gespeichert.");
                })
              }
            >
              Backup erstellen…
            </Button>
            <Button
              variant="outline"
              disabled={beschaeftigt}
              onClick={() => setRestoreDialog(true)}
            >
              <ArchiveRestoreIcon /> Wiederherstellen…
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BrushCleaningIcon className="size-4" /> Aufräumen
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={beschaeftigt}
                onClick={() =>
                  void lauf(async () => {
                    const ergebnis = await verwaisteDateienLoeschen();
                    toast.success(
                      ergebnis.geloescht === 0
                        ? "Keine verwaisten Dateien gefunden."
                        : `${ergebnis.geloescht} verwaiste ${ergebnis.geloescht === 1 ? "Datei" : "Dateien"} gelöscht (${ergebnis.behalten} behalten).`,
                    );
                  })
                }
              >
                Verwaiste Dateien entfernen
              </Button>
              <span className="text-xs text-muted-foreground">
                Löscht Dateien unter files/, die zu keinem Eintrag mehr gehören.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Select value={retentionTage} onValueChange={setRetentionTage}>
                <SelectTrigger className="w-36" aria-label="Aufbewahrung">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 Tage</SelectItem>
                  <SelectItem value="90">90 Tage</SelectItem>
                  <SelectItem value="365">1 Jahr</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                disabled={beschaeftigt}
                onClick={() =>
                  void lauf(async () => {
                    const anzahl = await protokollAufraeumen(Number(retentionTage));
                    toast.success(
                      anzahl === 0 ? "Nichts zu löschen." : `${anzahl} Protokolleinträge gelöscht.`,
                    );
                    await queryClient.invalidateQueries({ queryKey: ["system", "protokoll"] });
                    await queryClient.invalidateQueries({ queryKey: ["auswertung"] });
                  })
                }
              >
                Ältere Protokolleinträge löschen
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <RefreshCwIcon className="size-4" /> Updates
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              disabled={beschaeftigt}
              onClick={() =>
                void lauf(async () => {
                  setUpdate(await updatePruefen());
                })
              }
            >
              {beschaeftigt && <Loader2Icon className="animate-spin" />}
              Nach Updates suchen
            </Button>
            {update && (
              <p className="text-sm">
                Installiert: <span className="font-mono">{update.aktuelle_version}</span>
                {update.neueste_version === null ? (
                  <span className="text-muted-foreground">
                    {" "}
                    – noch kein Release veröffentlicht.
                  </span>
                ) : !istNeuereVersion(update.aktuelle_version, update.neueste_version) ? (
                  <span className="text-muted-foreground"> – du bist auf dem neuesten Stand.</span>
                ) : (
                  <>
                    {" "}
                    – Version <span className="font-mono">{update.neueste_version}</span> ist
                    verfügbar.{" "}
                    {update.url && (
                      <button
                        type="button"
                        className="text-primary underline underline-offset-2"
                        onClick={() => void oeffneImBrowser(update.url!)}
                      >
                        Zum Download
                      </button>
                    )}
                  </>
                )}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Protokoll (letzte 50 Anfragen)</CardTitle>
            <p className="text-xs text-muted-foreground">
              Ohne Inhalte: nur Zeitpunkt, Funktion, Anbieter, Modell, Tokens und Dauer.
            </p>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {(protokoll.data?.length ?? 0) === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Noch keine Einträge.</p>
            ) : (
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-1 pr-2 font-medium">Zeitpunkt</th>
                    <th className="px-2 py-1 font-medium">Funktion</th>
                    <th className="px-2 py-1 font-medium">Modell</th>
                    <th className="px-2 py-1 text-right font-medium">Tokens</th>
                    <th className="px-2 py-1 text-right font-medium">Dauer</th>
                    <th className="py-1 pl-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(protokoll.data ?? []).map((z) => (
                    <tr key={z.id} className="border-b border-border/50">
                      <td className="py-1 pr-2 whitespace-nowrap">
                        {z.zeitpunkt.toLocaleString("de-DE", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="px-2 py-1">{z.feature}</td>
                      <td className="max-w-40 truncate px-2 py-1 font-mono">{z.modell}</td>
                      <td className="px-2 py-1 text-right">
                        {(z.tokensEingabe ?? 0) + (z.tokensAusgabe ?? 0) || "–"}
                      </td>
                      <td className="px-2 py-1 text-right">{(z.dauerMs / 1000).toFixed(1)} s</td>
                      <td className="py-1 pl-2">{z.erfolg ? "ok" : "Fehler"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={restoreDialog} onOpenChange={setRestoreDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Backup wiederherstellen?</AlertDialogTitle>
            <AlertDialogDescription>
              Die aktuelle Datenbank wird durch das gewählte Backup ersetzt und die App neu
              gestartet. Änderungen seit dem Backup gehen verloren.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                void lauf(async () => {
                  await restoreEinspielen();
                })
              }
            >
              Backup wählen…
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
