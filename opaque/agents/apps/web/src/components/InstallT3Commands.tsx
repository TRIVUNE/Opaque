import { T } from "gt-react";
import { cn } from "~/lib/utils";

/** How to connect another computer: OPX runs there too, and nothing else is needed. */
export function InstallT3Commands({
  className,
}: {
  readonly command: string;
  readonly className?: string;
}) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      <T>Open OPX on that computer and start its agents.</T>
    </p>
  );
}
