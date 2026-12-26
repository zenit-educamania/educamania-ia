import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BRAND = path.join(ROOT, "brand");

const readJson = async (...parts) => JSON.parse(await readFile(path.join(BRAND, ...parts), "utf8"));

/** brand.json with the teacher pack, extra catalog texts and images. */
export async function loadBrand() {
  const brand = await readJson("brand.json");
  brand.pack = await readJson("pack.json");
  brand.catalogs = {};
  for (const file of await readdir(path.join(BRAND, "locales"))) {
    brand.catalogs[path.basename(file, ".json")] = await readJson("locales", file);
  }
  const image = (...parts) => readFile(path.join(BRAND, "assets", ...parts));
  brand.images = {
    "src/assets/rebost-icon.png": await image("app-icon.png"),
    "src/assets/R.webp": await image("mark.webp"),
    "src-tauri/icons/icon-source.png": await image("icon-source.png"),
  };
  for (const file of await readdir(path.join(BRAND, "assets/icons"))) {
    brand.images[`src-tauri/icons/${file}`] = await image("icons", file);
  }
  for (const file of await readdir(path.join(BRAND, "assets/avatars"))) {
    brand.images[`src/assets/avatars/${file}`] = await image("avatars", file);
  }
  return brand;
}

/** The same app under another identifier, so tests may erase its data. */
export function e2eBrand(brand) {
  return { ...brand, identifier: `${brand.identifier}.e2e`, slug: `${brand.slug}-e2e` };
}
