import { useSyncExternalStore } from "react";

/** A minimal observable. Lets long-lived objects outside React drive components. */
export class Store<State extends object> {
  private listeners = new Set<() => void>();

  constructor(private current: State) {}

  get state(): Readonly<State> {
    return this.current;
  }

  getSnapshot = () => this.current;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  protected patch(changes: Partial<State>) {
    this.current = { ...this.current, ...changes };
    for (const listener of [...this.listeners]) listener();
  }
}

export const useStore = <State extends object>(store: Store<State>) =>
  useSyncExternalStore(store.subscribe, store.getSnapshot);
