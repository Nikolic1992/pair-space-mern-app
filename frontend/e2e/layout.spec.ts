import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";
import { closeAll, enter, openAs, uniqueName } from "./helpers";

test.afterEach(closeAll);

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

/** No sideways scrolling, and no accessibility violations axe can detect. */
async function check(page: Page, name: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const found = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`);
  expect.soft(found, `${name} accessibility`).toEqual([]);
}

const SIZES = [
  { name: "desktop", width: 1440, height: 900, scheme: "dark" },
  { name: "phone", width: 375, height: 740, scheme: "light" },
] as const;

for (const { name, width, height, scheme } of SIZES) {
  test(`pages fit and are accessible: ${name}, ${scheme}`, async ({ browser }) => {
    const { page } = await openAs(browser, uniqueName("ada"));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const path of ["dashboard", "meetings", "pair", "interviews", "history", "settings"]) {
      await page.goto(`/${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await shot(page, `${name}-${path}`);
      await check(page, path);
    }
  });

  test(`rooms fit and are accessible: ${name}, ${scheme}`, async ({ browser }) => {
    test.setTimeout(75_000);
    const { page } = await openAs(browser, uniqueName("ada"));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const [opener, tabs] of [
      ["Create meeting", ["Chat", "People"]],
      ["New pair session", ["Notes", "Snippets"]],
      ["New interview", ["Questions", "Feedback"]],
    ] as const) {
      await page.goto("/dashboard");
      await page.getByRole("button", { name: opener }).click();
      await shot(page, `${name}-create-${tabs[0]}`);
      await check(page, `${opener} dialog`);
      await page.getByRole("button", { name: "Create and open" }).click();
      await expect(page.getByRole("button", { name: "Join now" })).toBeEnabled();
      await shot(page, `${name}-lobby`);
      await check(page, "lobby");
      const code = new URL(page.url()).pathname.slice(3);
      const guest = await openAs(browser, uniqueName("lin"), `/m/${code}`);
      await enter(page);
      if (opener === "Create meeting") {
        await enter(guest.page);
        await expect(page.getByTestId("remote-tile").locator("video")).toBeVisible();
      }
      await shot(page, `${name}-room-${tabs[0]}`);
      if (name === "phone") await page.getByRole("button", { name: "Meeting panel" }).click();
      for (const tab of tabs) {
        await page.getByRole("tab", { name: tab }).click();
        await shot(page, `${name}-panel-${tab}`);
        await check(page, `${opener} ${tab}`);
      }
      await guest.page.context().close();
    }
  });
}

test("the start page fits and is accessible", async ({ page }) => {
  for (const { name, width, height, scheme } of SIZES) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const mode of ["Pair session", "Interview", "Meeting"]) {
      await page.getByRole("tab", { name: mode }).click();
      await page.waitForTimeout(350); // the text fades between modes
      await shot(page, `${name}-landing-${mode}`);
      await check(page, `landing ${mode}`);
    }
  }
});

test("visitors can use the demo room on the start page", async ({ page }) => {
  await page.goto("/");
  const notes = page.getByLabel("Shared notes");
  // Write at the very top while the partner is typing further down.
  await notes.click();
  await notes.press("Control+Home");
  await notes.pressSequentially("Checkout. ", { delay: 40 });
  await expect(notes).toHaveValue(/^Checkout\. Bug: some customers are charged twice\.\n/);
  await expect(notes).toHaveValue(/What would you check first\?\n$/); // the partner is done
  await notes.press("Control+End");
  await notes.pressSequentially("Is the key reused?");
  await expect(notes).toHaveValue(/Is the key reused\?\nYes! One key per order/);

  await page.getByRole("button", { name: "Try my camera" }).click();
  await expect(page.getByLabel("Your camera", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Turn my camera off" }).click();
  await expect(page.getByLabel("Your camera", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Show the next way" }).click();
  await expect(page.getByRole("tab", { name: "Interview" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: /^Show "How would/ }).click();
  await expect(page.getByText("How would you stop an order")).toHaveCount(4);

  await page.getByRole("tab", { name: "Meeting" }).click();
  await page.getByLabel("Answer Mira").fill("Reads right");
  await page.getByLabel("Answer Mira").press("Enter");
  await expect(page.getByText("Makes sense.")).toBeVisible();

  await page.getByRole("button", { name: "Unplug the server" }).click();
  await expect(page.getByText("You're still talking.")).toBeVisible();

  const slider = page.getByRole("slider");
  await slider.fill("0");
  await expect(slider).toHaveValue("0");
  await page.getByLabel("Join with a link").fill("bcdf-ghjk-mnpq");
  await expect(page.getByRole("heading", { name: "There you are." })).toBeVisible();
});
