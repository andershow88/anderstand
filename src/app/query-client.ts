// App-weiter QueryClient: lokale Datenbank statt Server – Abfragen veralten nicht von allein,
// Services invalidieren gezielt (z. B. Auswertung nach jedem request_log-Eintrag).
import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: false } },
});
