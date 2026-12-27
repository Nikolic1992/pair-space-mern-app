import type { UserProfile } from "@contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { ErrorState, PageLoader } from "@/components/Feedback";
import { Field } from "@/components/Field";
import { LanguageSelect } from "@/components/LanguageSelect";
import { Page, Section } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keys, useMe } from "@/hooks/queries";
import { type ThemeChoice, useTheme } from "@/hooks/useTheme";
import { api, errorMessage } from "@/lib/api";

const THEMES: [ThemeChoice, string][] = [
  ["system", "Match system"],
  ["light", "Light"],
  ["dark", "Dark"],
];

export default function SettingsPage() {
  const { data: me, error, refetch } = useMe();
  const { theme, setTheme } = useTheme();
  return (
    <Page title="Settings">
      <Section title="Appearance">
        <fieldset>
          <legend className="sr-only">Theme</legend>
          <div className="flex flex-wrap gap-2">
            {THEMES.map(([value, label]) => (
              <label
                key={value}
                className="cursor-pointer rounded-md border px-3 py-2 text-sm transition-colors hover:bg-accent has-checked:border-peer has-checked:bg-peer-soft has-checked:font-medium has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  name="theme"
                  className="sr-only"
                  checked={theme === value}
                  onChange={() => setTheme(value)}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </Section>
      <Section title="Preferences">
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : me ? (
          <PreferencesForm me={me} />
        ) : (
          <PageLoader />
        )}
      </Section>
    </Page>
  );
}

function PreferencesForm({ me }: { me: UserProfile }) {
  const client = useQueryClient();
  const [headline, setHeadline] = useState(me.headline);
  const [defaultLanguage, setDefaultLanguage] = useState(me.defaultLanguage);
  const save = useMutation({
    mutationFn: () => api.updateMe({ headline, defaultLanguage }),
    onSuccess: (next) => {
      client.setQueryData(keys.me, next);
      toast.success("Settings saved");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="grid max-w-md gap-5">
      <Field id="headline" label="Headline" hint="Shown on your dashboard.">
        <Input
          id="headline"
          maxLength={80}
          value={headline}
          onChange={(event) => setHeadline(event.target.value)}
          placeholder="Backend developer, mostly Go"
          aria-describedby="headline-note"
        />
      </Field>
      <Field id="language" label="Default snippet language">
        <LanguageSelect id="language" value={defaultLanguage} onChange={setDefaultLanguage} className="w-full" />
      </Field>
      <Button type="submit" disabled={save.isPending} className="justify-self-start">
        Save settings
      </Button>
    </form>
  );
}
