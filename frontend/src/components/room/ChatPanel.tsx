import type { ChatMessage } from "@contracts";
import { useQueryClient } from "@tanstack/react-query";
import { MessageSquare, SendHorizontal } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { EmptyState, ErrorState } from "@/components/Feedback";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { appendMessage, useMessages } from "@/hooks/queries";
import { useSocket } from "@/hooks/useSocket";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_LENGTH = 2000;

export function MessageList({ code, selfId }: { code: string; selfId?: string }) {
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useMessages(code);
  const bottom = useRef<HTMLDivElement>(null);
  const messages = data?.pages.toReversed().flatMap((page) => page.items) ?? [];
  const newest = messages.at(-1)?.id;

  useEffect(() => {
    if (newest) bottom.current?.scrollIntoView({ block: "nearest" });
  }, [newest]);

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (data && messages.length === 0) {
    return (
      <EmptyState icon={MessageSquare} title="No messages yet">
        Links, commands and quick notes sent here stay with the meeting afterwards.
      </EmptyState>
    );
  }
  return (
    <>
      {hasNextPage && (
        <Button
          variant="ghost"
          size="sm"
          className="mb-3 w-full"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          Show earlier messages
        </Button>
      )}
      <ol className="space-y-3" aria-live="polite" aria-label="Messages">
        {messages.map((message, index) => (
          <Message
            key={message.id}
            message={message}
            own={message.sender.id === selfId}
            continued={messages[index - 1]?.sender.id === message.sender.id}
          />
        ))}
      </ol>
      <div ref={bottom} />
    </>
  );
}

function Message({
  message,
  own,
  continued,
}: {
  message: ChatMessage;
  own: boolean;
  continued: boolean;
}) {
  return (
    <li className={cn("border-l-2 pl-3", own ? "border-primary" : "border-peer", continued && "-mt-2")}>
      {!continued && (
        <p className="mb-0.5 flex items-baseline gap-2 text-sm">
          <span className="truncate font-medium">{own ? "You" : message.sender.name}</span>
          <time dateTime={message.createdAt} className="shrink-0 text-xs text-muted-foreground">
            {formatTime(message.createdAt)}
          </time>
        </p>
      )}
      <p className="text-sm wrap-anywhere whitespace-pre-wrap">{message.body}</p>
    </li>
  );
}

export function ChatPanel({
  code,
  selfId,
  online,
}: {
  code: string;
  selfId: string;
  online: boolean;
}) {
  const socket = useSocket();
  const client = useQueryClient();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || !socket || sending) return;
    setSending(true);
    setError(null);
    try {
      const result = await socket.timeout(8000).emitWithAck("chat:send", { body });
      if (result.ok) {
        appendMessage(client, code, result.data);
        setDraft("");
      } else {
        setError(result.message);
      }
    } catch {
      setError("Not sent. Check your connection and try again.");
    }
    setSending(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <MessageList code={code} selfId={selfId} />
      </div>
      <form onSubmit={send} className="border-t p-3">
        {error && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_LENGTH}
            rows={1}
            placeholder={online ? "Message everyone" : "Reconnecting"}
            aria-label="Message"
            className="max-h-40 min-h-9 resize-none py-1.5"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!draft.trim() || !online || sending}
            aria-label="Send message"
          >
            <SendHorizontal />
          </Button>
        </div>
      </form>
    </div>
  );
}
