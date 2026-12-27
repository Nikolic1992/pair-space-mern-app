export const meetingUrl = (code: string) => `${window.location.origin}/m/${code}`;

/** Accepts a bare ID, an ID without dashes, or a pasted invitation link. */
export function parseMeetingCode(input: string): string | null {
  const text = input.trim().toLowerCase();
  const fromLink = text.match(/\/m\/([a-z]{4}-[a-z]{4}-[a-z]{4})(?:[/?#]|$)/);
  if (fromLink) return fromLink[1]!;
  const letters = text.replace(/[\s-]/g, "");
  return /^[a-z]{12}$/.test(letters) ? letters.match(/.{4}/g)!.join("-") : null;
}

/** Only same-site paths may be used as a post-login destination. */
export const safeRedirect = (target: unknown) =>
  typeof target === "string" && /^\/(?![/\\])/.test(target) ? target : "/dashboard";
