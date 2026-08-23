// Externe Links: immer im Standardbrowser öffnen, nie in der App-WebView navigieren.
import { invoke, isTauri } from "@tauri-apps/api/core";

export async function oeffneImBrowser(url: string): Promise<void> {
  if (!isTauri()) {
    window.open(url, "_blank", "noopener");
    return;
  }
  await invoke("url_im_browser_oeffnen", { url });
}
