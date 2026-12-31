"use client";

import { useEffect } from "react";
import { Eye, EyeOff } from "lucide-react";
import { shouldIgnoreKey } from "@/components/add-menu";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { togglePrivacyHidden, usePrivacyHidden } from "@/lib/privacy";
import { cn } from "@/lib/utils";

export function PrivacyToggle() {
  const hidden = usePrivacyHidden();
  const label = hidden ? "Show amounts" : "Hide amounts";
  const Icon = hidden ? EyeOff : Eye;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "h" || shouldIgnoreKey(e)) return;
      e.preventDefault();
      togglePrivacyHidden();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            className={cn(
              "h-9 w-9",
              hidden
                ? "border-primary/45 bg-primary/15 text-primary"
                : "text-muted-foreground",
            )}
            aria-label={label}
            aria-pressed={hidden}
            aria-keyshortcuts="H"
            onClick={togglePrivacyHidden}
          />
        }
      >
        <Icon aria-hidden />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label} (H)</TooltipContent>
    </Tooltip>
  );
}
