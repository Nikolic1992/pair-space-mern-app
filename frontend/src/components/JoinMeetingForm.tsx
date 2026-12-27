import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseMeetingCode } from "@/lib/meeting-link";
import { Field } from "./Field";

export function JoinMeetingForm() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = parseMeetingCode(value);
    if (code) void navigate({ to: "/m/$code", params: { code } });
    else setError("Paste an invitation link or an ID like bcdf-ghjk-mnpq.");
  };

  return (
    <form onSubmit={submit} noValidate>
      <Field id="join-code" label="Join with a link or meeting ID" error={error}>
        <div className="flex gap-2">
          <Input
            id="join-code"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(undefined);
            }}
            placeholder="bcdf-ghjk-mnpq"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "join-code-note" : undefined}
            className="font-mono"
          />
          <Button type="submit" variant="outline">
            Join
          </Button>
        </div>
      </Field>
    </form>
  );
}
