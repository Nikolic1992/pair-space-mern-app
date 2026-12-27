import type { RoomParticipant } from "../types/contracts.js";

interface Seat {
  participant: RoomParticipant;
  socketId: string;
  graceTimer?: NodeJS.Timeout;
}

/**
 * Who is in which room right now. This is the authority on live membership.
 *
 * It is held in memory, so the server must run as a single instance. After a
 * restart, clients reconnect and rejoin, which rebuilds it.
 */
export class PresenceRegistry {
  private rooms = new Map<string, Map<string, Seat>>();
  private reservations = new Map<string, Set<string>>();

  constructor(private readonly graceMs: number) {}

  /** Holds a seat while the database is consulted, so a room can't be overfilled. */
  reserve(code: string, userId: string, capacity: number): boolean {
    const reserved = this.reservations.get(code) ?? new Set<string>();
    const taken = new Set([...(this.rooms.get(code)?.keys() ?? []), ...reserved]);
    if (!taken.has(userId) && taken.size >= capacity) return false;
    this.reservations.set(code, reserved.add(userId));
    return true;
  }

  release(code: string, userId: string) {
    const reserved = this.reservations.get(code);
    reserved?.delete(userId);
    if (reserved?.size === 0) this.reservations.delete(code);
  }

  /** Seats a participant. Returns the socket it displaced, if any. */
  join(code: string, participant: RoomParticipant, socketId: string): string | undefined {
    this.release(code, participant.id);
    const room = this.rooms.get(code) ?? new Map<string, Seat>();
    const previous = room.get(participant.id);
    clearTimeout(previous?.graceTimer);
    room.set(participant.id, { participant, socketId });
    this.rooms.set(code, room);
    return previous && previous.socketId !== socketId ? previous.socketId : undefined;
  }

  /** Marks a seat offline, and gives it up if nobody reclaims it in time. */
  suspend(code: string, userId: string, socketId: string, onExpire: () => void): boolean {
    const seat = this.rooms.get(code)?.get(userId);
    if (!seat || seat.socketId !== socketId) return false;
    seat.participant.online = false;
    seat.graceTimer = setTimeout(() => {
      if (this.leave(code, userId, socketId)) onExpire();
    }, this.graceMs);
    seat.graceTimer.unref();
    return true;
  }

  /** Only the socket holding the seat can give it up. */
  leave(code: string, userId: string, socketId: string): boolean {
    const room = this.rooms.get(code);
    const seat = room?.get(userId);
    if (!room || !seat || seat.socketId !== socketId) return false;
    clearTimeout(seat.graceTimer);
    room.delete(userId);
    if (room.size === 0) this.rooms.delete(code);
    return true;
  }

  closeRoom(code: string) {
    for (const seat of this.rooms.get(code)?.values() ?? []) clearTimeout(seat.graceTimer);
    this.rooms.delete(code);
    this.reservations.delete(code);
  }

  get(code: string, userId: string) {
    return this.rooms.get(code)?.get(userId);
  }

  list(code: string): RoomParticipant[] {
    return [...(this.rooms.get(code)?.values() ?? [])].map((seat) => seat.participant);
  }

  isOccupied = (code: string) => this.rooms.has(code);
  codes = () => [...this.rooms.keys()];
}
