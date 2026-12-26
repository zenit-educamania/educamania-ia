#!/usr/bin/env node
// Write a branded copy of this repository. The sources keep the upstream names,
// so merging an upstream release does not conflict with the brand.
//
//   node brand/scripts/apply.mjs [--out brand/out] [--release | --e2e]
//
// Every rule must match. A rule that finds nothing means upstream moved the
// text, and the script stops instead of shipping a half-branded app.

import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { e2eBrand, loadBrand, ROOT } from "./config.mjs";

const MANIFEST = ".brand-manifest.json";

// The name as a word of its own: not part of an identifier, a URL or a path.
const NAME = /(?<=\\[nr]|(?<![\w./-]))Rebost(?!\w)/g;

const FINNISH = { in: "n", issa: "ssa", ista: "sta", iin: "han", ia: "ta", ille: "lle", illa: "lla" };
const ENDINGS = {
  fi: (ending) => (FINNISH[ending] ? `:${FINNISH[ending]}` : null),
  sv: (ending) => (ending === "s" ? ":s" : null),
  nb: (ending) => (ending === "s" ? ":s" : null),
  da: (ending) => (ending === "s" ? ":s" : null),
  de: (ending) => (ending === "s" ? "" : null),
  cs: (ending) => (["u", "em"].includes(ending) ? "" : null),
};

/** A catalog text with the brand name, inflected as the language needs. */
export function brandText(text, locale, name) {
  return text.replace(/Rebost([a-zà-ÿ]*)/g, (word, ending) => {
    if (!ending) return name;
    const suffix = ENDINGS[locale]?.(ending) ?? null;
    if (suffix === null) throw new Error(`locales/${locale}.json: unknown form ${word}`);
    return name + suffix;
  });
}

function mapStrings(value, change) {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, change));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, change)]));
  }
  return value;
}

function merge(target, extra) {
  for (const [key, value] of Object.entries(extra)) {
    if (value && typeof value === "object") merge((target[key] ??= {}), value);
    else target[key] = value;
  }
  return target;
}

/** Exact replacements: [file, text or pattern, replacement]. */
function rules(brand) {
  const recipes = brand.pack.recipes;
  const colors = (entries) =>
    Object.entries(entries).map(([token, color]) => [
      "src/app.css",
      new RegExp(`(--color-${token}: )#[0-9a-f]{6};`, "g"),
      `$1${color};`,
    ]);
  return [
    ["src-tauri/src/reset.rs", '"io.rebost.desktop"', `"${brand.identifier}"`],
    ["src-tauri/src/policy.rs", /io\.rebost\.desktop/g, brand.identifier],
    ["src-tauri/src/policy.rs", "/Application Support/Rebost/", `/Application Support/${brand.name}/`],
    ["src-tauri/src/policy.rs", "/etc/rebost/", `/etc/${brand.slug}/`],
    ["src-tauri/src/lib.rs", 'file_name: Some("rebost".into())', `file_name: Some("${brand.slug}".into())`],
    ["src-tauri/src/chat/tools/web.rs", '"Rebost/"', `"${brand.userAgent}/"`],
    ["src-tauri/src/chat/tools/web.rs", /\(https:\/\/github\.com\/Frontierz-AI\/Rebost; [^)]+\)/, `(${brand.repository})`],
    ["src-tauri/src/engine/process.rs", '"Rebost/"', `"${brand.userAgent}/"`],
    ["src-tauri/src/engine/process.rs", "https://github.com/Frontierz-AI/Rebost", brand.repository],
    ["src-tauri/src/chat/images.rs", /rebost-images/g, `${brand.slug}-images`],
    ["src-tauri/src/chat/conversations.rs", /rebost-images/g, `${brand.slug}-images`],
    ["src-tauri/windows/installer-hooks.nsh", "https://github.com/Frontierz-AI/Rebost", brand.repository],
    ["src-tauri/Cargo.toml", /^version = "[^"]+"/m, `version = "${brand.version}"`],
    ["src-tauri/Cargo.toml", /^repository = .+$/m, `repository = "${brand.repository}"`],
    ["src-tauri/Cargo.toml", /^homepage = .+$/m, `homepage = "${brand.repository}"`],
    ["src-tauri/Cargo.toml", /^documentation = .+$/m, `documentation = "${brand.repository}#readme"`],
    ["src-tauri/Cargo.lock", /(name = "rebost"\nversion = ")[^"]+/, `$1${brand.version}`],
    ["scripts/latest-json.mjs", /`Rebost-\$\{version\}/g, `\`${brand.fileName}-\${version}`],
    // The fork also holds upstream's vX.Y.Z tags.
    ["scripts/latest-json.mjs", "/releases/download/v${version}/", "/releases/download/edu-v$${version}/"],
    ["scripts/release-windows.ps1", '"-d", "Rebost"', `"-d", "${brand.fileName}"`],
    ["scripts/build-windows-universal.ps1", "-d Rebost ", `-d "${brand.fileName}" `],
    ["src-tauri/windows/universal.nsi", /Rebost-setup\.exe/g, `${brand.fileName}-setup.exe`],
    ["src-tauri/linux/rpm-postun.sh", /\/usr\/lib\/Rebost/g, `/usr/lib/${brand.name.replaceAll(" ", "\\ ")}`],
    ["scripts/sign-engine-windows.ps1", '-d "Rebost"', `-d "${brand.name}"`],
    ["scripts/sign-windows-nsis.ps1", '-d "Rebost"', `-d "${brand.name}"`],
    [
      "src/lib/views/AboutWindow.svelte",
      '{t("officialLine")}\n    </p>',
      '{t("officialLine")}\n    </p>\n    <p class="mt-2 text-[11.5px] text-ink-soft">{t("about.basedOn")}</p>',
    ],
    [
      "src-tauri/src/recipes.rs",
      "pub(crate) const SHIPPED: &[(&str, bool)] = &[\n",
      `$&${recipes.map((recipe) => `    ("${recipe.id}", ${recipe.needsShelf}),\n`).join("")}`,
    ],
    [
      "src-tauri/src/recipes.rs",
      "pub const PACKS: &[Pack] = &[\n",
      `$&    Pack {\n        id: "${brand.pack.id}",\n        recipes: &[${recipes.map((recipe) => `"${recipe.id}"`).join(", ")}],\n    },\n`,
    ],
    ...colors(brand.colors.theme),
  ];
}

// AUR and Flathub packages belong to upstream; this test checks only those.
const REMOVED = ["src/lib/packaging.test.ts"];

const CODE = /^(index\.html|src\/.+\.(ts|svelte|css)|src-tauri\/src\/.+\.rs|src-tauri\/windows\/.+\.(nsh|nsi)|src-tauri\/Info\.plist)$/;
const CATALOG = /^locales\/(\w+)\.json$/;
const TAURI_CONF = /^src-tauri\/tauri(\.\w+)?\.conf\.json$/;

// Upstream names that must stay: [file, line pattern, why].
const KEPT = [
  ["src-tauri/src/engine/pin.rs", /github\.com\/Frontierz-AI\/Rebost\/releases\/download\/engine-/, "pinned engine files"],
  ["src-tauri/src/instance.rs", /gnome-shell\/Rebost|ai\.rebost\.Rebost/, "test data"],
  ["src-tauri/src/distribution.rs", /ai\.rebost\.Rebost/, "test data"],
  ["src-tauri/src/host.rs", /\/Rebost\.AppImage/, "test data"],
];

const stringify = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

/** The branded tree, in memory. `files` maps repository paths to contents. */
export function applyBrand(files, brand, { release = false } = {}) {
  if (release && !brand.updaterPubkey) throw new Error("brand.json: updaterPubkey is required for a release");
  const out = new Map(files);
  const read = (file) => {
    if (!out.has(file)) throw new Error(`${file}: missing, upstream moved it`);
    return out.get(file).toString("utf8").replaceAll("\r\n", "\n");
  };

  // The app shows the notes of its own version line. Upstream's would appear as ours.
  const line = brand.version.split(".").slice(0, 2);
  if (JSON.parse(read("locales/en.json")).whatsNew.releases[`v${line.join("_")}`]) {
    throw new Error(`brand.json: version ${line.join(".")} already has upstream's What's New. Use another one.`);
  }

  for (const file of REMOVED) {
    read(file);
    out.delete(file);
  }
  for (const [file, from, to] of rules(brand)) {
    const before = read(file);
    const after = before.replace(from, to);
    if (after === before) throw new Error(`${file}: rule found nothing for ${from}`);
    out.set(file, Buffer.from(after));
  }

  const css = read("src/app.css");
  const dark = css.indexOf('html[data-theme="dark"] {');
  if (dark < 0) throw new Error("src/app.css: dark theme not found");
  let darkCss = css.slice(dark);
  for (const [token, color] of Object.entries(brand.colors.dark)) {
    const pattern = new RegExp(`(--color-${token}: )#[0-9a-f]{6};`, "g");
    if (!pattern.test(darkCss)) throw new Error(`src/app.css: no dark --color-${token}`);
    darkCss = darkCss.replace(pattern, `$1${color};`);
  }
  out.set("src/app.css", Buffer.from(css.slice(0, dark) + darkCss));

  for (const file of out.keys()) {
    if (CODE.test(file)) {
      const before = read(file);
      const after = before.replace(NAME, brand.name);
      if (after !== before) out.set(file, Buffer.from(after));
      continue;
    }
    const locale = CATALOG.exec(file)?.[1];
    if (locale) {
      const catalog = mapStrings(JSON.parse(read(file)), (text) => brandText(text, locale, brand.name));
      // Languages we have not translated show our own texts in English.
      merge(catalog, structuredClone(brand.catalogs[locale] ?? brand.catalogs.en));
      out.set(file, stringify(catalog));
      continue;
    }
    if (TAURI_CONF.test(file)) {
      out.set(file, stringify(mapStrings(JSON.parse(read(file)), (text) => text.replace(NAME, brand.name))));
    }
  }

  const conf = JSON.parse(read("src-tauri/tauri.conf.json"));
  conf.productName = brand.name;
  conf.mainBinaryName = brand.slug;
  conf.version = brand.version;
  conf.identifier = brand.identifier;
  conf.plugins.updater.pubkey = brand.updaterPubkey ?? "";
  conf.bundle.publisher = brand.company;
  conf.bundle.copyright = `Copyright © 2026 ${brand.company}. Based on Rebost, © 2026 Frontierz (MIT)`;
  conf.bundle.resources.push("resources/legal/");
  out.set("src-tauri/tauri.conf.json", stringify(conf));

  const manifest = JSON.parse(read("package.json"));
  manifest.version = brand.version;
  out.set("package.json", stringify(manifest));

  out.set("src-tauri/resources/legal/REBOST-LICENSE.txt", Buffer.from(read("LICENSE")));
  out.set("src-tauri/resources/legal/THIRD-PARTY-NOTICES.md", Buffer.from(read("THIRD-PARTY-NOTICES.md")));

  for (const [file, image] of Object.entries(brand.images)) {
    read(file);
    out.set(file, image);
  }
  return out;
}

/** Visible upstream names left in a branded tree, as `file:line: text`. */
export function auditBrand(files) {
  const found = [];
  const visible = /(?<!\w)Rebost(?!\w)|frontierz|io\.rebost/i;
  for (const [file, content] of files) {
    if (CATALOG.test(file)) {
      const catalog = JSON.parse(content.toString("utf8"));
      delete catalog.about?.basedOn;
      mapStrings(catalog, (text) => {
        if (/rebost|frontierz/i.test(text)) found.push(`${file}: ${text}`);
        return text;
      });
    } else if (CODE.test(file)) {
      const kept = KEPT.filter(([name]) => name === file);
      content
        .toString("utf8")
        .split("\n")
        .forEach((line, index) => {
          if (/^\s*(\/\/|;|\*|\/\*)/.test(line) || !visible.test(line)) return;
          // Lower case is internal: crate paths, events, schemas, thread names.
          if (!/Rebost(?!\w)|frontierz|io\.rebost/i.test(line.replace(/\brebost(?=[-_:/.\w ";])/g, ""))) return;
          if (!kept.some(([, pattern]) => pattern.test(line))) found.push(`${file}:${index + 1}: ${line.trim()}`);
        });
    }
  }
  return found;
}

/** The working tree without `brand/`: tracked and new files, not ignored ones. */
export async function readSource(root = ROOT) {
  const list = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const files = new Map();
  for (const file of new Set(list.split("\0").filter((name) => name && !name.startsWith("brand/")))) {
    try {
      files.set(file, await readFile(path.join(root, file)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return files;
}

/** Write `files` to `out`, touching only what changed so builds stay incremental. */
export async function writeTree(files, out) {
  await mkdir(out, { recursive: true });
  let previous = [];
  try {
    previous = JSON.parse(await readFile(path.join(out, MANIFEST), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    if ((await readdir(out)).length > 0) throw new Error(`${out} is not a brand output folder`);
  }
  // Linters and Tailwind skip ignored folders. A Git root of its own stops
  // them from reading the ignore rules of the repository around it.
  execFileSync("git", ["init", "--quiet", out]);
  // Listed before writing, so an interrupted run still knows its files.
  const names = [...files.keys()];
  await writeFile(path.join(out, MANIFEST), JSON.stringify([...new Set([...previous, ...names])]));
  for (const file of previous) {
    if (!files.has(file)) await rm(path.join(out, file), { force: true });
  }
  for (const [file, content] of files) {
    const target = path.join(out, file);
    const current = await readFile(target).catch(() => null);
    if (current?.equals(content)) continue;
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  await writeFile(path.join(out, MANIFEST), JSON.stringify(names));
}

async function main(args) {
  const at = args.indexOf("--out");
  const out = path.resolve(ROOT, at < 0 ? "brand/out" : args[at + 1]);
  const [release, e2e] = [args.includes("--release"), args.includes("--e2e")];
  if (release && e2e) throw new Error("Use either --release or --e2e");
  const brand = e2e ? e2eBrand(await loadBrand()) : await loadBrand();
  const files = applyBrand(await readSource(), brand, { release });
  const left = auditBrand(files);
  if (left.length > 0) throw new Error(`Upstream name still visible:\n${left.join("\n")}`);
  await writeTree(files, out);
  console.log(`${brand.name} ${brand.version} written to ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
