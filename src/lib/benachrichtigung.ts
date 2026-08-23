// System-Benachrichtigungen (7.3, docs/03 §1): bei fertigen Jobs, wenn die App
// im Hintergrund ist; im Vordergrund reicht der Toast.
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

export async function jobBenachrichtigung(titel: string, text: string): Promise<void> {
  try {
    if (document.hasFocus()) return; // App sichtbar – der Toast reicht
    let erlaubt = await isPermissionGranted();
    if (!erlaubt) erlaubt = (await requestPermission()) === "granted";
    if (erlaubt) sendNotification({ title: titel, body: text });
  } catch {
    // Benachrichtigungen sind nie funktionskritisch
  }
}
