import type { PairSessionView, Snippet } from "@contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileCode2, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/CopyButton";
import { EmptyState, ErrorState } from "@/components/Feedback";
import { Field } from "@/components/Field";
import { LanguageSelect } from "@/components/LanguageSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { languageName } from "@/constants/languages";
import { keys, useMe, usePairSession } from "@/hooks/queries";
import { api, errorMessage } from "@/lib/api";

export function SnippetCard({ snippet, onRemove }: { snippet: Snippet; onRemove?: () => void }) {
  return (
    <article className="overflow-hidden rounded-lg border bg-card">
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-medium">{snippet.title}</h4>
          <p className="truncate text-xs text-muted-foreground">
            {languageName(snippet.language)} · {snippet.author.name}
          </p>
        </div>
        <CopyButton text={snippet.code} label="Copy" variant="ghost" />
        {onRemove && (
          <Button size="icon-sm" variant="ghost" onClick={onRemove} aria-label={`Remove ${snippet.title}`}>
            <Trash2 />
          </Button>
        )}
      </header>
      <pre tabIndex={0} className="max-h-80 overflow-auto p-3 text-[13px] leading-relaxed">
        <code>{snippet.code}</code>
      </pre>
    </article>
  );
}

export function SnippetsPanel({ code, isHost }: { code: string; isHost: boolean }) {
  const client = useQueryClient();
  const { data: me } = useMe();
  const { data, error, refetch } = usePairSession(code);
  const [adding, setAdding] = useState(false);
  const store = (view: PairSessionView) => client.setQueryData(keys.pair(code), view);
  const remove = useMutation({
    mutationFn: (id: string) => api.removeSnippet(code, id),
    onSuccess: store,
    onError: (reason) => toast.error(errorMessage(reason)),
  });

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      {adding ? (
        <SnippetForm
          code={code}
          defaultLanguage={me?.defaultLanguage ?? "typescript"}
          onSaved={(view) => {
            store(view);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <Plus /> Add snippet
        </Button>
      )}
      {data?.snippets.length === 0 && !adding && (
        <EmptyState icon={FileCode2} title="No snippets yet">
          Share code with its formatting intact, ready to copy into an editor.
        </EmptyState>
      )}
      {data?.snippets.map((snippet) => (
        <SnippetCard
          key={snippet.id}
          snippet={snippet}
          onRemove={
            isHost || snippet.author.id === me?.id ? () => remove.mutate(snippet.id) : undefined
          }
        />
      ))}
    </div>
  );
}

function SnippetForm({
  code,
  defaultLanguage,
  onSaved,
  onCancel,
}: {
  code: string;
  defaultLanguage: string;
  onSaved: (view: PairSessionView) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState(defaultLanguage);
  const [source, setSource] = useState("");
  const add = useMutation({
    mutationFn: () => api.addSnippet(code, { title: title.trim(), language, code: source }),
    onSuccess: onSaved,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate();
  };
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="snippet-title" label="Title">
          <Input
            id="snippet-title"
            autoFocus
            required
            maxLength={80}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field id="snippet-language" label="Language">
          <LanguageSelect id="snippet-language" value={language} onChange={setLanguage} className="w-full" />
        </Field>
      </div>
      <Field id="snippet-code" label="Code">
        <Textarea
          id="snippet-code"
          required
          rows={8}
          maxLength={20_000}
          spellCheck={false}
          value={source}
          onChange={(event) => setSource(event.target.value)}
          className="max-h-96 font-mono text-[13px]"
        />
      </Field>
      {add.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(add.error)}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={add.isPending || !title.trim() || !source.trim()}
        >
          Share snippet
        </Button>
      </div>
    </form>
  );
}
