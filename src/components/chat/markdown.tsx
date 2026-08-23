// Markdown-Darstellung für Assistentenantworten: react-markdown + Shiki-Codeblöcke mit Kopieren.
import { CheckIcon, CopyIcon } from "lucide-react";
import { createContext, memo, useContext, useEffect, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { createHighlighter, type Highlighter } from "shiki";
import { Button } from "@/components/ui/button";
import { oeffneImBrowser } from "@/lib/browser";
import { cn } from "@/lib/utils";

// Markiert Code innerhalb von <pre>: nur echter Inline-Code wird inline gerendert.
const PreKontext = createContext(false);

function MarkdownCode({ className, children }: { className?: string; children?: ReactNode }) {
  const imPre = useContext(PreKontext);
  if (!imPre) {
    return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{children}</code>;
  }
  const treffer = /language-(\w+)/.exec(className ?? "");
  const code = String(children).replace(/\n$/, "");
  return <CodeBlock sprache={treffer?.[1] ?? ""} code={code} />;
}

function MarkdownPre({ children }: { children?: ReactNode }) {
  return <PreKontext.Provider value={true}>{children}</PreKontext.Provider>;
}

function MarkdownLink({ href, children }: { href?: string; children?: ReactNode }) {
  // Ohne Override würde die WebView selbst auf die externe Seite navigieren
  return (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        if (href) void oeffneImBrowser(href);
      }}
    >
      {children}
    </a>
  );
}

const SPRACHEN = [
  "typescript",
  "javascript",
  "tsx",
  "jsx",
  "json",
  "bash",
  "shell",
  "python",
  "rust",
  "sql",
  "html",
  "css",
  "yaml",
  "markdown",
  "diff",
  "csharp",
  "java",
  "go",
];

let highlighterPromise: Promise<Highlighter> | undefined;
function ladeHighlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: SPRACHEN,
  });
  return highlighterPromise;
}

function CodeBlock({ sprache, code }: { sprache: string; code: string }) {
  const [html, setHtml] = useState<string | null>(null);
  const [kopiert, setKopiert] = useState(false);

  useEffect(() => {
    let aktiv = true;
    ladeHighlighter()
      .then((h) => {
        const lang = h.getLoadedLanguages().includes(sprache) ? sprache : "text";
        const ergebnis = h.codeToHtml(code, {
          lang,
          themes: { light: "github-light", dark: "github-dark" },
        });
        if (aktiv) setHtml(ergebnis);
      })
      .catch(() => {
        if (aktiv) setHtml(null);
      });
    return () => {
      aktiv = false;
    };
  }, [sprache, code]);

  async function kopieren() {
    await navigator.clipboard.writeText(code);
    setKopiert(true);
    window.setTimeout(() => setKopiert(false), 1500);
  }

  return (
    <div className="group/code relative my-2 overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between border-b bg-muted/50 px-3 py-1">
        <span className="font-mono text-xs text-muted-foreground">{sprache || "text"}</span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Code kopieren"
          onClick={() => void kopieren()}
        >
          {kopiert ? <CheckIcon /> : <CopyIcon />}
        </Button>
      </div>
      {html ? (
        <div
          className="overflow-x-auto text-[13px] [&_pre]:m-0 [&_pre]:bg-transparent! [&_pre]:p-3"
          // Shiki erzeugt das HTML lokal aus dem Code – keine fremden Inhalte
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <pre className="overflow-x-auto p-3 font-mono text-[13px]">{code}</pre>
      )}
    </div>
  );
}

/** Markdown mit Shiki-Codeblöcken; Streaming-tauglich (memoisiert je Textstand). */
export const Markdown = memo(function Markdown({ inhalt }: { inhalt: string }) {
  return (
    <div
      className={cn(
        "space-y-2 text-sm leading-relaxed select-text",
        "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
        "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5",
        "[&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:font-semibold",
        "[&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
        "[&_table]:w-full [&_th]:border [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:px-2 [&_td]:py-1",
      )}
    >
      <ReactMarkdown
        components={{
          code: MarkdownCode,
          pre: MarkdownPre,
          a: MarkdownLink,
        }}
      >
        {inhalt}
      </ReactMarkdown>
    </div>
  );
});
