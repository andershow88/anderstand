// Diktat (6.2): kontinuierliche Erkennung über das Azure Speech SDK – Live-Transkript
// wie Merkulys voice.js; der Key bleibt in Rust, der Webview bekommt nur das 10-Min-Token.
import { diktatToken } from "@/app/voice";

export interface DiktatSitzung {
  stopp: () => Promise<void>;
}

export async function diktatStarten(
  onZwischenstand: (text: string) => void,
  onErkannt: (text: string) => void,
  onFehler: (meldung: string) => void,
): Promise<DiktatSitzung> {
  const sdk = await import("microsoft-cognitiveservices-speech-sdk");
  const { token, region } = await diktatToken();
  const konfiguration = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  konfiguration.speechRecognitionLanguage = "de-DE";
  const audio = sdk.AudioConfig.fromDefaultMicrophoneInput();
  const erkenner = new sdk.SpeechRecognizer(konfiguration, audio);

  erkenner.recognizing = (_s, e) => {
    if (e.result.text) onZwischenstand(e.result.text);
  };
  erkenner.recognized = (_s, e) => {
    if (e.result.reason === sdk.ResultReason.RecognizedSpeech && e.result.text) {
      onErkannt(`${e.result.text} `);
    }
  };
  erkenner.canceled = (_s, e) => {
    if (e.reason === sdk.CancellationReason.Error) {
      onFehler(
        e.errorDetails?.includes("microphone") || e.errorDetails?.includes("permission")
          ? "Kein Mikrofon-Zugriff – bitte in den Systemeinstellungen erlauben."
          : "Diktat abgebrochen – bitte Azure-Speech-Key und Region prüfen.",
      );
    }
  };

  await new Promise<void>((erfolg, fehl) => {
    erkenner.startContinuousRecognitionAsync(erfolg, (f) => fehl(new Error(String(f))));
  });

  return {
    stopp: () =>
      new Promise<void>((erfolg) => {
        erkenner.stopContinuousRecognitionAsync(
          () => {
            erkenner.close();
            erfolg();
          },
          () => {
            erkenner.close();
            erfolg();
          },
        );
      }),
  };
}
