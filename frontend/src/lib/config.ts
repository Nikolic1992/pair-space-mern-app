const read = (value: string | undefined) => value?.trim().replace(/\/+$/, "") || undefined;

const apiUrl =
  read(import.meta.env.VITE_API_URL) ?? (import.meta.env.DEV ? "http://localhost:5001" : undefined);
const clerkKey = read(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

export const config = {
  apiUrl: apiUrl ?? "",
  socketUrl: read(import.meta.env.VITE_SOCKET_URL) ?? apiUrl ?? "",
  clerkKey: clerkKey ?? "",
};

/** Vite bakes these in at build time, so a gap here means the build lacked them. */
export const missingConfig = [
  !clerkKey?.startsWith("pk_") && "VITE_CLERK_PUBLISHABLE_KEY",
  !apiUrl && "VITE_API_URL",
].filter((name): name is string => Boolean(name));
