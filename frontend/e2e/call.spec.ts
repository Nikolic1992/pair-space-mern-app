import { expect, test } from "@playwright/test";
import {
  closeAll,
  connectionCount,
  displayName,
  enter,
  expectMoving,
  liveTracks,
  loudness,
  openAs,
  openConnections,
  remoteTile,
  startMeeting,
  uniqueName,
} from "./helpers";

test.afterEach(closeAll);

test("two people hold a complete call", async ({ browser }) => {
  test.setTimeout(90_000);
  const alice = await openAs(browser, uniqueName("alice"));
  const path = await startMeeting(alice.page);
  await enter(alice.page);
  await expect(alice.page.getByText("You're the only one here")).toBeVisible();

  // Bob opens the link signed out, signs in, and lands back in the meeting.
  const bob = await openAs(browser, uniqueName("bob"), path);
  await expect(bob.page.getByText(`Hosted by ${displayName(alice.name)}`)).toBeVisible();
  await enter(bob.page);

  await test.step("video and audio flow both ways", async () => {
    await Promise.all([expectMoving(alice.page, bob), expectMoving(bob.page, alice)]);
    const [a, b] = await Promise.all([loudness(alice.page), loudness(bob.page)]);
    expect(Math.min(a, b)).toBeGreaterThan(0.02);
  });

  await test.step("muting silences the other side, and unmuting restores it", async () => {
    await alice.page.getByRole("button", { name: "Mute microphone" }).click();
    await expect(remoteTile(bob.page, alice).getByLabel("Muted")).toBeVisible();
    await expect.poll(() => loudness(bob.page)).toBeLessThan(0.005);
    await alice.page.getByRole("button", { name: "Unmute microphone" }).click();
    await expect(remoteTile(bob.page, alice).getByLabel("Muted")).toBeHidden();
    await expect.poll(() => loudness(bob.page)).toBeGreaterThan(0.02);
  });

  await test.step("the camera turns off for real, and comes back", async () => {
    const before = await liveTracks(alice.page);
    await alice.page.getByRole("button", { name: "Turn camera off" }).click();
    await expect(remoteTile(bob.page, alice).locator("video")).toHaveCount(0);
    expect(await liveTracks(alice.page)).toBe(before - 1);
    await alice.page.getByRole("button", { name: "Turn camera on" }).click();
    await expectMoving(bob.page, alice);
  });

  await test.step("screen sharing replaces the camera, then hands it back", async () => {
    await alice.page.getByRole("button", { name: "Share screen" }).click();
    await expect(alice.page.getByText("You're sharing your screen")).toBeVisible();
    await expect(remoteTile(bob.page, alice).getByLabel("Sharing their screen")).toBeVisible();
    await expectMoving(bob.page, alice);
    // Ending the capture is what the browser's own "Stop sharing" bar does.
    await alice.page.evaluate(() => {
      const track = window.__tracks.at(-1)!;
      track.stop();
      track.dispatchEvent(new Event("ended"));
    });
    await expect(alice.page.getByRole("button", { name: "Share screen" })).toBeVisible();
    await expect(remoteTile(bob.page, alice).getByLabel("Sharing their screen")).toBeHidden();
    await expectMoving(bob.page, alice);
  });

  // None of the above may have needed a second connection.
  expect(await connectionCount(alice.page)).toBe(1);
  expect(await connectionCount(bob.page)).toBe(1);

  await test.step("chat reaches both, with an unread count when hidden", async () => {
    await bob.page.getByRole("tab", { name: "People" }).click();
    await alice.page.getByLabel("Message", { exact: true }).fill("Look at <b>line 40</b>");
    await alice.page.getByLabel("Message", { exact: true }).press("Enter");
    await expect(bob.page.getByRole("tab", { name: "Chat 1" })).toBeVisible();
    await bob.page.getByRole("tab", { name: "Chat" }).click();
    await expect(bob.page.getByText("Look at <b>line 40</b>")).toBeVisible();
    await bob.page.getByLabel("Message", { exact: true }).fill("On it");
    await bob.page.getByRole("button", { name: "Send message" }).click();
    await expect(alice.page.getByText("On it")).toBeVisible();
  });

  await test.step("leaving releases devices and connections", async () => {
    await bob.page.getByRole("button", { name: "Leave" }).click();
    await expect(bob.page.getByText("You left the meeting")).toBeVisible();
    expect(await liveTracks(bob.page)).toBe(0);
    expect(await openConnections(bob.page)).toBe(0);
    await expect(alice.page.getByTestId("remote-tile")).toHaveCount(0);
    expect(await openConnections(alice.page)).toBe(0);
  });

  await test.step("rejoining and refreshing both work", async () => {
    await bob.page.getByRole("button", { name: "Rejoin" }).click();
    await enter(bob.page);
    await expectMoving(alice.page, bob);
    await bob.page.reload();
    await enter(bob.page);
    await Promise.all([expectMoving(alice.page, bob), expectMoving(bob.page, alice)]);
    await expect(alice.page.getByTestId("remote-tile")).toHaveCount(1);
  });

  await test.step("the host ends it for everyone, and it becomes history", async () => {
    await alice.page.getByRole("button", { name: "More ways to leave" }).click();
    await alice.page.getByRole("menuitem", { name: "End for everyone" }).click();
    await expect(bob.page.getByText("This meeting has ended")).toBeVisible();
    expect(await liveTracks(bob.page)).toBe(0);
    await bob.page.getByRole("link", { name: "See details" }).click();
    await expect(bob.page.getByText("On it")).toBeVisible();
    await expect(bob.page.getByRole("list", { name: "Participants" })).toContainText(
      displayName(alice.name),
    );
  });

  expect(alice.problems).toEqual([]);
  expect(bob.problems).toEqual([]);
});

test("a dropped signaling connection does not interrupt the call", async ({ browser }) => {
  const alice = await openAs(browser, uniqueName("alice"));
  const path = await startMeeting(alice.page);
  await enter(alice.page);
  const bob = await openAs(browser, uniqueName("bob"), path);
  await enter(bob.page);
  await expectMoving(alice.page, bob);

  const dropped = await fetch(`http://localhost:5102/drop?user=${bob.name}`);
  expect(await dropped.text()).toBe("1");
  await expect(bob.page.getByText("Reconnecting to PairSpace")).toBeVisible();
  await expect(bob.page.getByText("Reconnecting to PairSpace")).toBeHidden();
  await Promise.all([expectMoving(alice.page, bob), expectMoving(bob.page, alice)]);
  expect(await connectionCount(alice.page)).toBe(1);
  expect(await connectionCount(bob.page)).toBe(1);

  // Signaling works again: a state change still gets through.
  await bob.page.getByRole("button", { name: "Mute microphone" }).click();
  await expect(remoteTile(alice.page, bob).getByLabel("Muted")).toBeVisible();
});

test("three people connect to each other", async ({ browser }) => {
  const alice = await openAs(browser, uniqueName("alice"));
  const path = await startMeeting(alice.page);
  await enter(alice.page);
  const [bob, carol] = await Promise.all([
    openAs(browser, uniqueName("bob"), path),
    openAs(browser, uniqueName("carol"), path),
  ]);
  await Promise.all([enter(bob.page), enter(carol.page)]);
  await Promise.all([
    expectMoving(alice.page, bob),
    expectMoving(alice.page, carol),
    expectMoving(bob.page, alice),
    expectMoving(bob.page, carol),
    expectMoving(carol.page, alice),
    expectMoving(carol.page, bob),
  ]);
});

test("someone with no camera or microphone can still join and watch", async ({ browser }) => {
  const alice = await openAs(browser, uniqueName("alice"));
  const path = await startMeeting(alice.page);
  await enter(alice.page);

  const bob = await openAs(browser, uniqueName("bob"));
  await bob.page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await bob.page.goto(path);
  await expect(bob.page.getByText("Your browser is blocking the camera")).toBeVisible();
  await enter(bob.page);
  await expectMoving(bob.page, alice);
  await expect(remoteTile(alice.page, bob).getByLabel("Muted")).toBeVisible();
  // Sharing a screen needs no camera and no new connection.
  await bob.page.getByRole("button", { name: "Share screen" }).click();
  await expectMoving(alice.page, bob);
});

test("opening the meeting in a second tab moves the call there", async ({ browser }) => {
  const alice = await openAs(browser, uniqueName("alice"));
  const path = await startMeeting(alice.page);
  await enter(alice.page);
  const second = await alice.page.context().newPage();
  await second.goto(path);
  await enter(second);
  await expect(alice.page.getByText("You joined from another tab")).toBeVisible();
  expect(await liveTracks(alice.page)).toBe(0);
});
