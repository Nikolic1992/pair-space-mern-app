import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocalMedia } from "@/lib/local-media";

interface FakeTrack {
  kind: string;
  enabled: boolean;
  readyState: string;
  contentHint: string;
  onended: (() => void) | null;
  getSettings: () => { deviceId: string };
  stop: () => void;
}
let opened: FakeTrack[] = [];
const makeTrack = (kind: string) => {
  const track: FakeTrack = {
    kind,
    enabled: true,
    readyState: "live",
    onended: null,
    contentHint: "",
    getSettings: () => ({ deviceId: `${kind}-1` }),
    stop: () => {
      track.readyState = "ended";
    },
  };
  opened.push(track);
  return track;
};
const makeStream = (kinds: string[]) => {
  const tracks = kinds.map(makeTrack);
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((t) => t.kind === "audio"),
    getVideoTracks: () => tracks.filter((t) => t.kind === "video"),
  };
};
const live = () => opened.filter((track) => track.readyState === "live").map((t) => t.kind);
const wanted = (c: MediaStreamConstraints) =>
  [c.audio && "audio", c.video && "video"].filter(Boolean) as string[];

const devices = {
  getUserMedia: vi.fn(),
  getDisplayMedia: vi.fn(),
  enumerateDevices: async () => [],
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
};

beforeEach(() => {
  opened = [];
  devices.getUserMedia.mockReset().mockImplementation(async (c) => makeStream(wanted(c)));
  devices.getDisplayMedia.mockReset().mockImplementation(async () => makeStream(["video"]));
  Object.defineProperty(navigator, "mediaDevices", { value: devices, configurable: true });
});

describe("LocalMedia", () => {
  it("keeps the microphone when there is no camera", async () => {
    devices.getUserMedia.mockImplementation(async (c) => {
      if (c.video) throw new DOMException("", "NotFoundError");
      return makeStream(["audio"]);
    });
    const media = new LocalMedia();
    await media.start();
    expect(media.state).toMatchObject({ ready: true, audio: true, video: false, audioError: null });
    expect(media.state.videoError).toContain("No camera found");
  });

  it("mutes without closing the microphone, but closes the camera when off", async () => {
    const media = new LocalMedia();
    await media.start();
    await media.setAudio(false);
    expect(media.state.micTrack!.enabled).toBe(false);
    expect(live()).toEqual(["audio", "video"]);
    await media.setVideo(false);
    expect(live()).toEqual(["audio"]);
    await media.setVideo(true);
    expect(media.state.video).toBe(true);
  });

  it("ends in the last requested state after rapid clicks, with one camera open", async () => {
    const media = new LocalMedia();
    await media.start();
    await Promise.all([media.setVideo(false), media.setVideo(true), media.setVideo(false)]);
    expect(media.state.video).toBe(false);
    expect(live()).toEqual(["audio"]);
  });

  it("releases a camera that was granted after the user already left", async () => {
    let grant = () => {};
    devices.getUserMedia.mockImplementation(
      (c) => new Promise((resolve) => (grant = () => resolve(makeStream(wanted(c))))),
    );
    const media = new LocalMedia();
    const starting = media.start();
    media.stop();
    grant();
    await starting;
    expect(opened).toHaveLength(2);
    expect(live()).toEqual([]);
  });

  it("treats a cancelled screen picker as a choice, not an error", async () => {
    const media = new LocalMedia();
    await media.start();
    devices.getDisplayMedia.mockRejectedValueOnce(new DOMException("", "NotAllowedError"));
    expect(await media.startScreen()).toBeNull();
    expect(media.state.screen).toBe(false);
  });

  it("reopens the same device after it vanished, and keeps a muted mic muted", async () => {
    vi.useFakeTimers();
    const media = new LocalMedia();
    await media.start();
    await media.setAudio(false);
    devices.getUserMedia.mockRejectedValueOnce(new DOMException("", "NotFoundError"));
    opened[0]!.onended!();
    expect(media.state.audioError).toContain("Trying to reconnect");
    await vi.advanceTimersByTimeAsync(3_100);
    expect(media.state.micTrack).toBe(opened.at(-1));
    expect(media.state).toMatchObject({ audio: false, audioError: null });
    expect(opened.at(-1)!.enabled).toBe(false);
    expect(devices.getUserMedia).toHaveBeenLastCalledWith({
      audio: { deviceId: { exact: "audio-1" } },
    });
    vi.useRealTimers();
  });

  it("stops trying when the device stays away or the user leaves", async () => {
    vi.useFakeTimers();
    const media = new LocalMedia();
    await media.start();
    devices.getUserMedia.mockRejectedValue(new DOMException("", "NotFoundError"));
    opened[1]!.onended!();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(media.state.videoError).toContain("Turn it on again");
    opened[0]!.onended!();
    const calls = devices.getUserMedia.mock.calls.length;
    media.stop();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(devices.getUserMedia).toHaveBeenCalledTimes(calls);
    vi.useRealTimers();
  });

  it("notices when the browser stops the share or a device is unplugged", async () => {
    const media = new LocalMedia();
    await media.start();
    await media.startScreen();
    expect(media.state.screen).toBe(true);
    opened.at(-1)!.onended!();
    expect(media.state).toMatchObject({ screen: false, screenTrack: null, video: true });
    opened[1]!.onended!();
    expect(media.state).toMatchObject({ video: false, cameraTrack: null });
    expect(media.state.videoError).toContain("disconnected");
  });
});
