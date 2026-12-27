import type { ServerToClientEvents } from "@contracts";
import { type ReactNode, createContext, use, useEffect, useEffectEvent, useState } from "react";
import { io } from "socket.io-client";
import { sessionToken } from "@/lib/api";
import { config } from "@/lib/config";
import type { AppSocket } from "@/lib/room-session";

const RETRY_REFUSED_MS = 3_000;
const SocketContext = createContext<AppSocket | null>(null);

/** One socket per signed-in tab, shared by meetings and incoming calls. */
export function SocketProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<AppSocket | null>(null);

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;
    const next: AppSocket = io(config.socketUrl, {
      transports: ["websocket", "polling"],
      // Asked for on every attempt, because Clerk tokens live for a minute.
      auth: (send) => {
        sessionToken().then(
          (token) => send({ token }),
          () => send({}),
        );
      },
    });
    // Socket.IO retries network failures, but not a refusal by the server.
    next.on("connect_error", () => {
      if (next.active) return;
      clearTimeout(retry);
      retry = setTimeout(() => next.connect(), RETRY_REFUSED_MS);
    });

    // Says goodbye, so others see us leave now and not after a timeout.
    const onHide = () => next.disconnect();
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the socket needs a matching cleanup
    setSocket(next);

    return () => {
      clearTimeout(retry);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      next.disconnect();
      setSocket(null);
    };
  }, []);

  return <SocketContext value={socket}>{children}</SocketContext>;
}

/** Null only for the first moment after signing in. */
export const useSocket = () => use(SocketContext);

export function useSocketEvent<Event extends keyof ServerToClientEvents>(
  event: Event,
  handler: ServerToClientEvents[Event],
) {
  const socket = useSocket();
  const onEvent = useEffectEvent((...args: unknown[]) =>
    (handler as (...args: unknown[]) => void)(...args),
  );
  useEffect(() => {
    if (!socket) return;
    const listener = (...args: unknown[]) => onEvent(...args);
    socket.on(event, listener as never);
    return () => {
      socket.off(event, listener as never);
    };
  }, [socket, event]);
}
