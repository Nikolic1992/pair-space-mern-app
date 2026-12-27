/**
 * Stands in for @clerk/react in browser tests only, see vite.e2e.config.ts.
 * It signs in with a name, and gets real signed tokens from the test backend.
 */
import { type FormEvent, type ReactNode, useState } from "react";

const KEY = "e2e-user";
const current = () => localStorage.getItem(KEY);

const getToken = async () => {
  const user = current();
  if (!user) return null;
  return (await fetch(`http://localhost:5102/token?user=${user}`)).text();
};

const signOut = async () => {
  localStorage.removeItem(KEY);
  window.location.assign("/");
};

export const ClerkProvider = ({ children }: { children: ReactNode }) => children;

export function useAuth() {
  const user = current();
  return { isLoaded: true, isSignedIn: Boolean(user), userId: user, getToken, signOut };
}

export function SignIn({ forceRedirectUrl }: { forceRedirectUrl: string }) {
  const [name, setName] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    localStorage.setItem(KEY, name);
    window.location.assign(forceRedirectUrl);
  };
  return (
    <form onSubmit={submit}>
      <input aria-label="Test user" value={name} onChange={(event) => setName(event.target.value)} />
      <button type="submit">Continue</button>
    </form>
  );
}

export const SignUp = SignIn;
export const UserProfile = () => <p>Clerk profile</p>;
