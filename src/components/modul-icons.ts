import {
  BookOpenIcon,
  Building2Icon,
  ChartColumnIcon,
  FileTextIcon,
  HouseIcon,
  ImageIcon,
  LaughIcon,
  LinkIcon,
  MailIcon,
  MessageSquareIcon,
  MicIcon,
  MonitorCogIcon,
  SettingsIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import type { ModulId, ZielId } from "@/core/shell/module";

export const MODUL_ICONS: Readonly<Record<ModulId, LucideIcon>> = {
  start: HouseIcon,
  chat: MessageSquareIcon,
  dokumente: FileTextIcon,
  url: LinkIcon,
  bildstudio: ImageIcon,
  wissensbasis: BookOpenIcon,
  werkzeuge: WrenchIcon,
  witz: LaughIcon,
  mail: MailIcon,
  handelsregister: Building2Icon,
  voice: MicIcon,
  auswertung: ChartColumnIcon,
  einstellungen: SettingsIcon,
  system: MonitorCogIcon,
};

export const ZIEL_ICONS: Readonly<Record<ZielId, LucideIcon>> = {
  chat: MessageSquareIcon,
  dokument: FileTextIcon,
  url: LinkIcon,
  bild: ImageIcon,
  wissensbasis: BookOpenIcon,
  werkzeuge: WrenchIcon,
  witz: LaughIcon,
};
