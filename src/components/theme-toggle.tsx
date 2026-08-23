import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "@/app/theme-context";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { THEME_CHOICES, THEME_LABELS, isThemeChoice } from "@/core/theme/theme";

const ICONS = {
  system: MonitorIcon,
  light: SunIcon,
  dark: MoonIcon,
} as const;

/** Umschalter Hell / Dunkel / System (Darstellung). */
export function ThemeToggle() {
  const { choice, setTheme } = useTheme();
  const CurrentIcon = ICONS[choice];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Darstellung wählen – aktuell: ${THEME_LABELS[choice]}`}
          title={`Darstellung: ${THEME_LABELS[choice]}`}
        >
          <CurrentIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={choice}
          onValueChange={(value) => {
            if (isThemeChoice(value)) setTheme(value);
          }}
        >
          {THEME_CHOICES.map((option) => {
            const Icon = ICONS[option];
            return (
              <DropdownMenuRadioItem key={option} value={option}>
                <Icon />
                {THEME_LABELS[option]}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
