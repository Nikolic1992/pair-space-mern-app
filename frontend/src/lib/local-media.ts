import { Store } from "./store";

type Kind = "audio" | "video";

export interface LocalMediaState {
  /** False until the first permission prompt has been answered. */
  ready: boolean;
  audio: boolean;
  video: boolean;
  screen: boolean;
  micTrack: MediaStreamTrack | null;
  cameraTrack: MediaStreamTrack | null;
  screenTrack: MediaStreamTrack | null;
  audioError: string | null;
  videoError: string | null;
  devices: MediaDeviceInfo[];
  micId: string | null;
  cameraId: string | null;
}

const initial: LocalMediaState = {
  ready: false,
  audio: false,
  video: false,
  screen: false,
  micTrack: null,
  cameraTrack: null,
  screenTrack: null,
  audioError: null,
  videoError: null,
  devices: [],
  micId: null,
  cameraId: null,
};

/** Waits between attempts to reopen a device that vanished mid-call. */
const REOPEN_DELAYS_MS = [1_000, 2_000, 4_000];

const LABEL = { audio: "microphone", video: "camera" } as const;

export function describeMediaError(error: unknown, kind: Kind): string {
  const device = LABEL[kind];
  switch ((error as DOMException | undefined)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return `Your browser is blocking the ${device}. Allow it in the site settings next to the address bar.`;
    case "NotFoundError":
    case "OverconstrainedError":
      return `No ${device} found. Connect one and try again.`;
    case "NotReadableError":
    case "AbortError":
      return `The ${device} is in use by another app. Close it and try again.`;
    default:
      return `The ${device} could not be started.`;
  }
}

export const canShareScreen = () =>
  typeof navigator.mediaDevices?.getDisplayMedia === "function";

/** Owns every local track: starting, stopping, switching, and releasing them. */
export class LocalMedia extends Store<LocalMediaState> {
  /** Bumped on stop(). A permission prompt answered after that is discarded. */
  private generation = 0;
  private work: Promise<unknown> = Promise.resolve();

  constructor() {
    super(initial);
  }

  async start() {
    const { generation } = this;
    if (!navigator.mediaDevices?.getUserMedia) {
      const reason = "Camera and microphone need a secure (HTTPS) connection.";
      this.patch({ ready: true, audioError: reason, videoError: reason });
      return;
    }
    navigator.mediaDevices.addEventListener("devicechange", this.refreshDevices);
    // Ask for both in one prompt. If that fails, ask for each, so a missing
    // camera doesn't cost someone their microphone.
    try {
      const stream = await navigator.mediaDevices.getUserMedia(this.constraints(true, true));
      if (!this.keep(stream, generation)) return;
      this.adopt("audio", stream.getAudioTracks()[0]!);
      this.adopt("video", stream.getVideoTracks()[0]!);
    } catch {
      if (generation !== this.generation) return;
      await this.open("audio", generation);
      await this.open("video", generation);
    }
    if (generation !== this.generation) return;
    this.patch({ ready: true });
    await this.refreshDevices();
  }

  /** Releases every device. The camera light goes off. */
  stop() {
    this.generation++;
    navigator.mediaDevices?.removeEventListener("devicechange", this.refreshDevices);
    const { micTrack, cameraTrack, screenTrack, micId, cameraId } = this.state;
    for (const track of [micTrack, cameraTrack, screenTrack]) this.release(track);
    this.patch({ ...initial, micId, cameraId });
  }

  /** Muting keeps the device open, so unmuting is instant. */
  setAudio = (on: boolean) =>
    this.serialize(async (generation) => {
      const { micTrack } = this.state;
      if (!micTrack) {
        if (on) await this.open("audio", generation);
        return;
      }
      micTrack.enabled = on;
      this.patch({ audio: on });
    });

  /** Turning the camera off releases it, so its light goes off too. */
  setVideo = (on: boolean) =>
    this.serialize(async (generation) => {
      if (on === this.state.video) return;
      if (on) return this.open("video", generation);
      this.release(this.state.cameraTrack);
      this.patch({ video: false, cameraTrack: null });
    });

  selectDevice = (kind: Kind, deviceId: string) =>
    this.serialize(async (generation) => {
      const key = kind === "audio" ? "micTrack" : "cameraTrack";
      const wasOn = this.state[kind];
      this.patch(kind === "audio" ? { micId: deviceId } : { cameraId: deviceId });
      if (!this.state[key]) return;
      this.release(this.state[key]);
      await this.open(kind, generation);
      if (kind === "audio" && !wasOn && this.state.micTrack) {
        this.state.micTrack.enabled = false;
        this.patch({ audio: false });
      }
    });

  /** Resolves to an error message, or null if it worked or the user cancelled. */
  async startScreen(): Promise<string | null> {
    if (this.state.screen) return null;
    const { generation } = this;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });
      if (!this.keep(stream, generation)) return null;
      const track = stream.getVideoTracks()[0]!;
      track.contentHint = "detail"; // favour sharp text over smooth motion
      // Fires when the user presses the browser's own "Stop sharing" button.
      track.onended = () => this.stopScreen();
      this.patch({ screen: true, screenTrack: track });
      return null;
    } catch (error) {
      if ((error as DOMException).name === "NotAllowedError") return null;
      return "Your screen could not be shared. Check your system's screen recording permission.";
    }
  }

  stopScreen = () => {
    this.release(this.state.screenTrack);
    this.patch({ screen: false, screenTrack: null });
  };

  /* ------------------------------ Internals ------------------------------ */

  private constraints(audio: boolean, video: boolean): MediaStreamConstraints {
    const { micId, cameraId } = this.state;
    return {
      audio: audio && {
        echoCancellation: true,
        noiseSuppression: true,
        ...(micId && { deviceId: { ideal: micId } }),
      },
      video: video && {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        ...(cameraId && { deviceId: { ideal: cameraId } }),
      },
    };
  }

  private async open(kind: Kind, generation: number) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        this.constraints(kind === "audio", kind === "video"),
      );
      if (this.keep(stream, generation)) this.adopt(kind, stream.getTracks()[0]!);
    } catch (error) {
      if (generation === this.generation) this.lose(kind, describeMediaError(error, kind));
    }
  }

  private adopt(kind: Kind, track: MediaStreamTrack) {
    const id = track.getSettings().deviceId ?? null;
    track.onended = () => void this.reopen(kind, id);
    if (kind === "audio") {
      this.patch({ audio: track.enabled, micTrack: track, micId: id, audioError: null });
    } else {
      this.patch({ video: true, cameraTrack: track, cameraId: id, videoError: null });
    }
  }

  /**
   * The device went away by itself: a driver reset, a loose cable, a headset
   * out of range. Such things often come back within seconds. Only the same
   * device is reopened, never a different camera the user didn't choose.
   */
  private async reopen(kind: Kind, deviceId: string | null) {
    const { generation } = this;
    const wasMuted = kind === "audio" && !this.state.audio;
    const isBack = () => Boolean(kind === "audio" ? this.state.micTrack : this.state.cameraTrack);
    this.lose(kind, `Your ${LABEL[kind]} was disconnected. Trying to reconnect it.`);

    for (const delay of deviceId ? REOPEN_DELAYS_MS : []) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (generation !== this.generation) return; // left the call meanwhile
      await this.serialize(async () => {
        if (isBack()) return; // the user was faster
        const only = { deviceId: { exact: deviceId! } };
        const stream = await navigator.mediaDevices.getUserMedia({ [kind]: only }).catch(() => null);
        if (!stream || !this.keep(stream, generation)) return;
        const track = stream.getTracks()[0]!;
        track.enabled = !wasMuted;
        this.adopt(kind, track);
      });
      if (generation !== this.generation || isBack()) return;
    }
    this.lose(kind, `Your ${LABEL[kind]} was disconnected. Turn it on again once it's back.`);
  }

  private lose(kind: Kind, reason: string) {
    if (kind === "audio") this.patch({ audio: false, micTrack: null, audioError: reason });
    else this.patch({ video: false, cameraTrack: null, videoError: reason });
  }

  /** Stops the stream if we were torn down while the prompt was open. */
  private keep(stream: MediaStream, generation: number) {
    if (generation === this.generation) return true;
    for (const track of stream.getTracks()) track.stop();
    return false;
  }

  private release(track: MediaStreamTrack | null) {
    if (!track) return;
    track.onended = null;
    track.stop();
  }

  private serialize(step: (generation: number) => Promise<unknown>) {
    const { generation } = this;
    const next = this.work.then(() => {
      if (generation === this.generation) return step(generation);
    });
    this.work = next.catch(() => {});
    return next.then(() => {});
  }

  private refreshDevices = async () => {
    const { generation } = this;
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (generation !== this.generation) return;
    this.patch({ devices: devices.filter((device) => device.deviceId && device.label) });
  };
}
