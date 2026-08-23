// Werkzeuge (5.1–5.5): PDF-, OCR-, Konvertierungs- und Hilfswerkzeuge in fünf Gruppen
// (Aufteilung wie Merkulys MerkurTools-Seite).
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BilderZuPdfWerkzeug,
  PdfZuBildernWerkzeug,
  RotierenWerkzeug,
  SeitenWerkzeug,
  WasserzeichenWerkzeug,
  ZusammenfuehrenWerkzeug,
} from "@/components/werkzeuge/pdf-werkzeuge";
import {
  EntschluesselnWerkzeug,
  HashWerkzeug,
  KomprimierenWerkzeug,
  MetadatenWerkzeug,
  PasswortWerkzeug,
  VerschluesselnWerkzeug,
} from "@/components/werkzeuge/sicherheit-werkzeuge";
import {
  DurchsuchbarWerkzeug,
  OcrWerkzeug,
  StichpunkteWerkzeug,
  TextWerkzeug,
} from "@/components/werkzeuge/inhalt-werkzeuge";
import {
  OfficeZuPdfWerkzeug,
  PdfZuOfficeWerkzeug,
  PdfaWerkzeug,
} from "@/components/werkzeuge/konvertieren-werkzeuge";
import { QrWerkzeug } from "@/components/werkzeuge/qr-werkzeug";

const GRUPPEN = [
  { id: "sicherheit", titel: "Sicherheit" },
  { id: "bearbeiten", titel: "Bearbeiten" },
  { id: "konvertieren", titel: "Konvertieren" },
  { id: "inhalt", titel: "Inhalt & Analyse" },
  { id: "hilfsmittel", titel: "Hilfsmittel" },
] as const;

export function WerkzeugeScreen() {
  return (
    <Tabs defaultValue="bearbeiten" className="flex min-h-0 flex-1 flex-col">
      <div className="border-b px-6 py-2">
        <TabsList>
          {GRUPPEN.map((g) => (
            <TabsTrigger key={g.id} value={g.id}>
              {g.titel}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-6 py-6">
          <TabsContent value="sicherheit" className="grid gap-4 md:grid-cols-2">
            <VerschluesselnWerkzeug />
            <EntschluesselnWerkzeug />
            <MetadatenWerkzeug />
            <HashWerkzeug />
          </TabsContent>
          <TabsContent value="bearbeiten" className="grid gap-4 md:grid-cols-2">
            <ZusammenfuehrenWerkzeug />
            <SeitenWerkzeug />
            <RotierenWerkzeug />
            <KomprimierenWerkzeug />
            <WasserzeichenWerkzeug />
          </TabsContent>
          <TabsContent value="konvertieren" className="grid gap-4 md:grid-cols-2">
            <OfficeZuPdfWerkzeug />
            <PdfZuOfficeWerkzeug />
            <PdfaWerkzeug />
            <BilderZuPdfWerkzeug />
            <PdfZuBildernWerkzeug />
          </TabsContent>
          <TabsContent value="inhalt" className="grid gap-4 md:grid-cols-2">
            <TextWerkzeug />
            <OcrWerkzeug />
            <DurchsuchbarWerkzeug />
            <StichpunkteWerkzeug />
          </TabsContent>
          <TabsContent value="hilfsmittel" className="grid gap-4 md:grid-cols-2">
            <QrWerkzeug />
            <PasswortWerkzeug />
          </TabsContent>
        </div>
      </div>
    </Tabs>
  );
}
