"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

const subscribe = () => () => {};

/** Dark mode switch. The theme follows the system setting until the user flips the switch. */
export function ThemeSwitch() {
  const { resolvedTheme, systemTheme, setTheme } = useTheme();
  // The theme is unknown during server rendering, so render the switch only in the browser.
  const isBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  if (!isBrowser) return <div className="h-5 w-24" aria-hidden />;

  return (
    <div className="flex items-center gap-2">
      <Moon className="size-4 text-muted-foreground" aria-hidden />
      <Label htmlFor="theme-switch" className="text-sm max-sm:sr-only">
        Dark mode
      </Label>
      <Switch
        id="theme-switch"
        checked={resolvedTheme === "dark"}
        onCheckedChange={(dark) => {
          const wanted = dark ? "dark" : "light";
          // Matching the system again means "follow the system" again, so the override can be undone.
          setTheme(wanted === systemTheme ? "system" : wanted);
        }}
      />
    </div>
  );
}
