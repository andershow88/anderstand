// MIME-Typ einer Audiodatei aus der Endung (Voicestudio 6.3/6.4) – Anbieter und
// <audio>-Element brauchen den passenden Typ, sonst wird WAV/M4A als MP3 fehlgedeutet.

const AUDIO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  webm: "audio/webm",
  flac: "audio/flac",
};

export function audioMimeAusName(dateiname: string): string {
  const endung = dateiname.toLowerCase().split(".").pop() ?? "";
  return AUDIO_MIME[endung] ?? "audio/mpeg";
}
