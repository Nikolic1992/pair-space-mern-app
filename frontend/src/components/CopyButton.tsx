import { Check, Copy } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/hooks/useCopy";

export function CopyButton({
  text,
  label,
  ...props
}: { text: string; label: string } & ComponentProps<typeof Button>) {
  const { copied, copy } = useCopy();
  return (
    <Button type="button" variant="outline" size="sm" {...props} onClick={() => void copy(text)}>
      {copied ? <Check /> : <Copy />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </Button>
  );
}
