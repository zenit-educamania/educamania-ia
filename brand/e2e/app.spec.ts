import { expect, test } from "@playwright/test";
import { App, brand } from "./app";

const app = new App();
test.describe.configure({ mode: "serial" });
test.beforeAll(() => app.start({ fresh: true }));
test.afterAll(() => app.stop());

test("the first launch welcomes the user with our name and logo", async () => {
  await expect(app.page.getByRole("heading", { name: app.t("onboarding.welcome") })).toBeVisible();
  expect(app.t("onboarding.welcome")).toContain(brand.name);
  await expect(app.page.getByRole("img", { name: brand.name })).toBeVisible();
  await expect(app.page.getByText(/rebost/i)).toHaveCount(0);
});

test("the AI can be installed later", async () => {
  await app.page.getByRole("button", { name: app.t("onboarding.continue") }).click();
  await app.page.getByRole("button", { name: app.t("onboarding.skipLater") }).click();
  await expect(app.page.getByRole("textbox", { name: app.t("chat.messageLabel") })).toBeVisible();
  await expect(app.page.getByText(/rebost/i)).toHaveCount(0);
});

test("a shelf can be created", async () => {
  await app.page.getByRole("button", { name: app.t("nav.shelves"), exact: true }).first().click();
  await app.page.getByRole("button", { name: app.t("shelves.createFirst") }).click();
  await app.page.getByRole("textbox").first().fill("Biología 3.º ESO");
  await app.page.keyboard.press("Enter");
  await expect(app.page.getByText("Biología 3.º ESO").first()).toBeVisible();
});

test("a teacher can add the teaching recipes", async () => {
  await app.page.getByRole("button", { name: app.t("nav.recipes"), exact: true }).first().click();
  const pack = app.page.getByRole("listitem").filter({ hasText: app.t("recipes.packs.teaching.description") });
  await pack.getByRole("button", { name: app.t("recipes.addPack") }).click();
  await expect(pack.getByRole("button", { name: app.t("recipes.packAdded") })).toBeDisabled();
});

test("About shows our version and credits Rebost", async () => {
  await app.page.evaluate(() => (window as any).__TAURI_INTERNALS__.invoke("show_about_window"));
  const about = await app.window((url) => url.includes("about"));
  await expect(about.getByRole("heading", { name: brand.name })).toBeVisible();
  await expect(about.getByText(app.t("about.basedOn"))).toBeVisible();
  await expect(about.getByText(brand.version)).toBeVisible();
});

test("the shelf survives a restart", async () => {
  await app.stop();
  await app.start({ fresh: false });
  await app.page.getByRole("button", { name: app.t("nav.shelves"), exact: true }).first().click();
  await expect(app.page.getByText("Biología 3.º ESO").first()).toBeVisible();
});
