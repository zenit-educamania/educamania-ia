import { expect, test } from "@playwright/test";
import { App } from "./app";

// Downloads a 1.2 GB model, so it runs only when asked: E2E_CHAT=1 pnpm e2e
const MODEL = { reference: "unsloth/Qwen3.5-2B-GGUF", name: "Qwen3.5 2B" };
const app = new App();

test.skip(!process.env.E2E_CHAT, "Set E2E_CHAT=1 to download a model and chat");
test.describe.configure({ mode: "serial", timeout: 15 * 60_000 });
test.beforeAll(() => app.start({ fresh: false }));
test.afterAll(() => app.stop());

test("the app answers a question with a local model", async () => {
  await app.page.evaluate(
    ({ reference, name }) =>
      (window as any).__TAURI_INTERNALS__.invoke("model_install", {
        source: "huggingface",
        reference,
        name,
        license: "Apache-2.0",
      }),
    MODEL,
  );
  await app.page.getByRole("button", { name: app.t("nav.chat"), exact: true }).first().click();
  const send = app.page.getByRole("button", { name: app.t("chat.sendMessage") });
  await expect(send).toBeVisible({ timeout: 12 * 60_000 });
  await app.page
    .getByRole("textbox", { name: app.t("chat.messageLabel") })
    .fill("¿Cuál es la capital de Francia? Responde con una sola palabra.");
  await expect(send).toBeEnabled({ timeout: 120_000 });
  await send.click();
  await expect(app.page.getByText(/par[ií]s/i).first()).toBeVisible({ timeout: 180_000 });
  await expect(app.page.getByText(/rebost/i)).toHaveCount(0);
});
