import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import { e2eBrand, loadBrand, ROOT } from "../scripts/config.mjs";

export const brand = e2eBrand(await loadBrand());
const PORT = 9333;

/** Folders the test app writes to. Only ever those of the `.e2e` identifier. */
function dataFolders(): string[] {
  if (!brand.identifier.endsWith(".e2e")) throw new Error("Refusing to erase the data of a real app");
  return [process.env.APPDATA!, process.env.LOCALAPPDATA!].map((base) => path.join(base, brand.identifier));
}

export class App {
  private process?: ChildProcess;
  private browser?: Browser;
  page!: Page;
  private catalog: unknown;

  async start({ fresh }: { fresh: boolean }) {
    if (fresh) {
      for (const folder of dataFolders()) rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    }
    const exe = path.join(ROOT, "src-tauri/target/debug", `${brand.slug}.exe`);
    if (!existsSync(exe)) throw new Error(`${exe} is missing. Run: pnpm e2e:build`);
    this.process = spawn(exe, [], {
      stdio: "ignore",
      env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
    });
    this.browser = await this.connect();
    this.page = await this.window((url) => !url.includes("about"));
    // The page starts in English and changes language once the settings load.
    await this.page.waitForFunction(() => "__TAURI_INTERNALS__" in window);
    const locale: string = await this.page.evaluate(
      async () => (await (window as any).__TAURI_INTERNALS__.invoke("settings_get")).resolvedLocale,
    );
    await this.page.waitForFunction((expected) => document.documentElement.lang === expected, locale);
    this.catalog = JSON.parse(readFileSync(path.join(ROOT, "brand/out-e2e/locales", `${locale}.json`), "utf8"));
  }

  private async connect(): Promise<Browser> {
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        return await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    throw new Error("The app did not open its window");
  }

  /** The open window whose address matches. */
  async window(matches: (url: string) => boolean): Promise<Page> {
    for (let attempt = 0; attempt < 60; attempt++) {
      const page = this.browser!.contexts()
        .flatMap((context) => context.pages())
        .find((candidate) => candidate.url().includes("tauri") && matches(candidate.url()));
      if (page) return page;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error("Window not found");
  }

  /** A text of the app in the language it opened in. */
  t(key: string): string {
    const text = key.split(".").reduce<any>((node, part) => node?.[part], this.catalog);
    if (typeof text !== "string") throw new Error(`No text for ${key}`);
    return text;
  }

  async stop() {
    await this.browser?.close().catch(() => undefined);
    const child = this.process;
    if (child && child.exitCode === null) {
      const gone = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await gone;
    }
  }
}
