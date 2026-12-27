import { type Browser, type BrowserContext, type Page, expect } from "@playwright/test";

declare global {
  interface Window {
    __tracks: MediaStreamTrack[];
    __connections: RTCPeerConnection[];
  }
}

/** Records every device track and peer connection the page creates. */
function instrument() {
  window.__tracks = [];
  window.__connections = [];
  const devices = navigator.mediaDevices;
  for (const name of ["getUserMedia", "getDisplayMedia"] as const) {
    const original = devices[name].bind(devices);
    devices[name] = async (options?: MediaStreamConstraints) => {
      const stream = await original(options);
      window.__tracks.push(...stream.getTracks());
      // Too many calls at once can make Chrome drop its fake camera everywhere.
      // Say so, because it looks exactly like a missing remote video.
      for (const track of stream.getTracks()) {
        track.addEventListener("ended", ({ isTrusted }) => {
          if (isTrusted) console.error(`Chrome ended the ${track.kind} device`);
        });
      }
      return stream;
    };
  }
  const Native = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends Native {
    constructor(config?: RTCConfiguration) {
      super(config);
      window.__connections.push(this);
    }
  };
}

let counter = 0;
/** Names are unique per test so that parallel tests never share an account. */
export const uniqueName = (base: string) => `${base}${process.pid}x${++counter}`;
export const displayName = (name: string) => name[0]!.toUpperCase() + name.slice(1);

const opened: BrowserContext[] = [];
/** Ends every call the test started, so it can't slow down the next one. */
export const closeAll = () => Promise.all(opened.splice(0).map((context) => context.close()));

export async function openAs(browser: Browser, name: string, path = "/dashboard") {
  const context = await browser.newContext();
  opened.push(context);
  await context.addInitScript(instrument);
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    problems.push(message.text());
    if (message.text().startsWith("Chrome ended")) console.warn(`${name}: ${message.text()}`);
  });
  await page.goto(path);
  await page.getByLabel("Test user").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  return { page, name, problems };
}
export type Person = Awaited<ReturnType<typeof openAs>>;

export async function enter(page: Page) {
  await page.getByRole("button", { name: "Join now" }).click();
  await expect(page.getByTestId("self-tile")).toBeVisible();
}

/** Creates a meeting from the dashboard. Returns its path. */
export async function startMeeting(page: Page) {
  await page.getByRole("button", { name: "Start meeting now" }).click();
  await page.waitForURL("**/m/*");
  return new URL(page.url()).pathname;
}

export const remoteTile = (page: Page, person: Person) =>
  page.getByTestId("remote-tile").filter({ hasText: displayName(person.name) });

/** Passes only if new frames are actually being decoded and shown. */
export async function expectMoving(page: Page, person: Person) {
  const video = remoteTile(page, person).locator("video");
  await expect(video).toBeVisible();
  const frames = () =>
    video.evaluate((el: HTMLVideoElement) => el.getVideoPlaybackQuality().totalVideoFrames);
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.videoWidth)).toBeGreaterThan(2);
  const before = await frames();
  await expect.poll(frames).toBeGreaterThan(before + 5);
}

/** The loudest sample received over about two seconds. The fake mic beeps every second. */
export const loudness = (page: Page) =>
  page.evaluate(async () => {
    const element = document.querySelector("audio");
    const stream = element?.srcObject as MediaStream | null;
    if (!stream || stream.getAudioTracks().length === 0) return -1;
    const context = new AudioContext();
    await context.resume();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let peak = 0;
    for (let i = 0; i < 80; i++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      analyser.getFloatTimeDomainData(samples);
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    }
    await context.close();
    return peak;
  });

export const liveTracks = (page: Page) =>
  page.evaluate(() => window.__tracks.filter((track) => track.readyState === "live").length);
export const connectionCount = (page: Page) => page.evaluate(() => window.__connections.length);
export const openConnections = (page: Page) =>
  page.evaluate(
    () => window.__connections.filter((pc) => pc.connectionState !== "closed").length,
  );
