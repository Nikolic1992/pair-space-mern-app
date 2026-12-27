import { type Page, expect, test } from "@playwright/test";
import { closeAll, displayName, enter, expectMoving, openAs, startMeeting, uniqueName } from "./helpers";

test.afterEach(closeAll);

async function create(page: Page, opener: string, fill: (page: Page) => Promise<void>) {
  await page.getByRole("button", { name: opener }).click();
  await fill(page);
  await page.getByRole("button", { name: "Create and open" }).click();
  await page.waitForURL("**/m/*");
  return new URL(page.url()).pathname;
}

test("pair sessions share notes and snippets", async ({ browser }) => {
  const alice = await openAs(browser, uniqueName("alice"));
  const path = await create(alice.page, "New pair session", (page) =>
    page.getByLabel("Title").fill("Flaky checkout"),
  );
  await enter(alice.page);
  const bob = await openAs(browser, uniqueName("bob"), path);
  await enter(bob.page);
  await expectMoving(alice.page, bob);

  const notes = (page: Page) => page.getByLabel("Shared notes");
  await notes(alice.page).fill("top\n\nbottom");
  await expect(notes(bob.page)).toHaveValue("top\n\nbottom");

  // Both type at once, in different places. Nothing may be lost.
  await notes(alice.page).press("Control+Home");
  await notes(bob.page).press("Control+End");
  await Promise.all([
    notes(alice.page).pressSequentially("ALICE WAS HERE ", { delay: 25 }),
    notes(bob.page).pressSequentially(" BOB WAS HERE", { delay: 25 }),
  ]);
  const merged = "ALICE WAS HERE top\n\nbottom BOB WAS HERE";
  await expect(notes(alice.page)).toHaveValue(merged);
  await expect(notes(bob.page)).toHaveValue(merged);

  await bob.page.getByRole("tab", { name: "Snippets" }).click();
  await alice.page.getByRole("tab", { name: "Snippets" }).click();
  await bob.page.getByRole("button", { name: "Add snippet" }).click();
  await bob.page.getByLabel("Title").fill("Guard");
  await bob.page.getByLabel("Language").click();
  await bob.page.getByRole("option", { name: "Python" }).click();
  await bob.page.getByLabel("Code").fill("def f():\n    return 1");
  await bob.page.getByRole("button", { name: "Share snippet" }).click();
  await expect(alice.page.locator("pre")).toHaveText("def f():\n    return 1");
  await expect(alice.page.getByText(`Python · ${displayName(bob.name)}`)).toBeVisible();

  // The tab was closed and reopened: the notes are still there.
  await alice.page.getByRole("tab", { name: "Notes" }).click();
  await expect(notes(alice.page)).toHaveValue(merged);
});

test("interviews keep the interviewer's side private", async ({ browser }) => {
  test.setTimeout(75_000);
  const alice = await openAs(browser, uniqueName("alice"));
  const path = await create(alice.page, "New interview", async (page) => {
    await page.getByLabel("Position").fill("Staff engineer");
    await page.getByLabel("Questions, one per line").fill("Explain ICE\nDesign a queue");
  });
  await enter(alice.page);

  const bob = await openAs(browser, uniqueName("bob"), path);
  const received: string[] = [];
  bob.page.on("response", async (response) => {
    if (response.url().includes(":5101/api")) received.push(await response.text().catch(() => ""));
  });
  await bob.page.getByRole("button", { name: "Ask to join" }).click();
  await expect(bob.page.getByText("to let you in")).toBeVisible();
  await alice.page.getByRole("tab", { name: "People 1" }).click();
  await alice.page.getByRole("button", { name: "Admit" }).click();
  await expect(bob.page.getByTestId("self-tile")).toBeVisible();
  await expectMoving(alice.page, bob);

  await expect(bob.page.getByRole("tab")).toHaveText(["Questions", "Chat", "People"]);
  await expect(bob.page.getByText("No questions yet")).toBeVisible();
  await alice.page.getByRole("tab", { name: "Questions" }).click();
  await alice.page.getByRole("button", { name: "Reveal to candidate" }).first().click();
  await expect(bob.page.getByText("Explain ICE")).toBeVisible();

  await alice.page.getByRole("button", { name: "Start timer" }).click();
  await expect(bob.page.getByRole("timer")).toContainText(/0:0[2-9]/);
  await expect(bob.page.getByRole("button", { name: "Pause timer" })).toHaveCount(0);

  await alice.page.getByRole("tab", { name: "My notes" }).click();
  await alice.page.getByLabel("Private notes").fill("CONFIDENTIAL impression");
  await expect(alice.page.getByText("Saved, visible only to you")).toBeVisible();
  await alice.page.getByRole("tab", { name: "Feedback" }).click();
  await alice.page.getByRole("button", { name: "Save feedback" }).click();
  await expect(alice.page.getByText("Choose a score").first()).toBeVisible();
  for (const group of ["Technical skills", "Problem solving", "Communication"]) {
    await alice.page.getByRole("group", { name: group }).getByText("4").click();
  }
  await alice.page.getByRole("group", { name: "Recommendation" }).getByText("Strong yes").click();
  await alice.page.getByRole("button", { name: "Save feedback" }).click();
  await expect(alice.page.getByRole("button", { name: "Update feedback" })).toBeVisible();

  await alice.page.getByRole("button", { name: "More ways to leave" }).click();
  await alice.page.getByRole("menuitem", { name: "End for everyone" }).click();
  await alice.page.getByRole("link", { name: "See details" }).click();
  await expect(alice.page.getByLabel("Private notes")).toHaveValue("CONFIDENTIAL impression");
  await bob.page.getByRole("link", { name: "See details" }).click();
  await expect(bob.page.getByText("Explain ICE")).toBeVisible();
  expect(received.length).toBeGreaterThan(3);
  expect(received.join()).not.toMatch(/CONFIDENTIAL|Design a queue|privateNotes|recommendation/);
});

test("invitations ring, and scheduled meetings show as upcoming", async ({ browser }) => {
  const [alice, bob] = [
    await openAs(browser, uniqueName("alice")),
    await openAs(browser, uniqueName("bob")),
  ];
  await expect(bob.page.getByText("Your meetings will show up here")).toBeVisible();
  await create(alice.page, "Create meeting", (page) => page.getByLabel("Title").fill("Quick sync"));
  await enter(alice.page);
  await alice.page.getByRole("tab", { name: "People" }).click();
  await alice.page.getByLabel("Ring someone on PairSpace").fill(`${bob.name}@example.com`);
  await alice.page.getByRole("button", { name: "Invite" }).click();
  await expect(bob.page.getByText(`${displayName(alice.name)} is inviting you`)).toBeVisible();
  await bob.page.getByRole("button", { name: "Join", exact: true }).last().click();
  await enter(bob.page);
  await expectMoving(alice.page, bob);

  await alice.page.goto("/dashboard");
  await alice.page.getByRole("button", { name: "Create meeting" }).click();
  await alice.page.getByLabel("Title").fill("Planning");
  const tomorrow = new Date(Date.now() + 86_400_000);
  const local = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60_000);
  await alice.page.getByLabel("Start time").fill(local.toISOString().slice(0, 16));
  await alice.page.getByRole("button", { name: "Schedule meeting" }).click();
  await expect(alice.page.getByRole("heading", { name: "Upcoming" })).toBeVisible();
  await expect(alice.page.getByRole("listitem").filter({ hasText: "Planning" })).toContainText("Tomorrow");
});

test("outsiders and bad links get clear answers", async ({ browser }) => {
  const eve = await openAs(browser, uniqueName("eve"), "/m/bcdf-ghjk-mnpq");
  await expect(eve.page.getByText("No meeting has that ID")).toBeVisible();
  await eve.page.goto("/dashboard");
  await eve.page.getByLabel("Join with a link or meeting ID").fill("nope");
  await eve.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(eve.page.getByText("Paste an invitation link")).toBeVisible();
  await eve.page.goto("/no-such-page");
  await expect(eve.page.getByText("Page not found")).toBeVisible();
});

test("newcomers give their name first, and are greeted by their own clock", async ({ browser }) => {
  const host = await openAs(browser, uniqueName("host"));
  const path = await startMeeting(host.page);

  const { page } = await openAs(browser, uniqueName("nameless"), path);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter your first name")).toBeVisible();
  await page.getByLabel("First name").fill("Grace");
  await page.getByLabel("Last name").fill("Hopper");
  await page.getByRole("button", { name: "Continue" }).click();
  // Straight on to the meeting they were invited to.
  await expect(page.getByRole("button", { name: "Join now" })).toBeVisible();

  // One moment, two places: 9 in the morning in New York, 11 at night in Tokyo.
  for (const [timezoneId, hello] of [
    ["America/New_York", "Good morning, Grace"],
    ["Asia/Tokyo", "Good evening, Grace"],
  ]) {
    const context = await browser.newContext({ timezoneId, storageState: await page.context().storageState() });
    const away = await context.newPage();
    await away.clock.setFixedTime(new Date("2026-01-05T14:00:00Z"));
    await away.goto("/dashboard");
    await expect(away.getByRole("heading", { name: hello })).toBeVisible();
    await context.close();
  }
});
