import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { applyBrand, auditBrand, brandText, readSource, writeTree } from "./apply.mjs";
import { e2eBrand, loadBrand } from "./config.mjs";

let source;
let brand;
let branded;
const text = (files, name) => files.get(name).toString("utf8");
const json = (files, name) => JSON.parse(text(files, name));

before(async () => {
  source = await readSource();
  brand = await loadBrand();
  branded = applyBrand(source, brand);
});

describe("catalog wording", () => {
  it("replaces the name and keeps the rest of the sentence", () => {
    assert.equal(brandText("Rebost's folder\nRebostについて", "ja", "Acme"), "Acme's folder\nAcmeについて");
  });

  it("inflects Finnish and Swedish names with a colon", () => {
    assert.equal(brandText("Tietoja Rebostista", "fi", "Acme IA"), "Tietoja Acme IA:sta");
    assert.equal(brandText("Rebosts mapp", "sv", "Acme IA"), "Acme IA:s mapp");
  });

  it("stops on an ending it does not know", () => {
    assert.throws(() => brandText("Rebostxyz", "fi", "Acme"), /Rebostxyz/);
  });
});

describe("branded tree", () => {
  it("leaves no visible upstream name outside the allow list", () => {
    assert.deepEqual(auditBrand(branded, brand), []);
  });

  it("detects a visible name that slipped through", () => {
    const leaked = new Map(branded);
    leaked.set("index.html", Buffer.from("<title>Rebost</title>"));
    assert.equal(auditBrand(leaked, brand).length, 1);
  });

  it("keeps persisted keys and internal schemas", () => {
    assert.ok(json(branded, "locales/es.json").chat.writtenByRebost);
    assert.match(text(branded, "src-tauri/src/search/schema.rs"), /rebost-search\/v\d/);
  });

  it("installs beside Rebost without sharing data, executable or updates", () => {
    const conf = json(branded, "src-tauri/tauri.conf.json");
    const original = json(source, "src-tauri/tauri.conf.json");
    assert.equal(conf.identifier, brand.identifier);
    assert.equal(conf.mainBinaryName, brand.slug);
    assert.equal(conf.productName, brand.name);
    assert.notEqual(conf.plugins.updater.pubkey, original.plugins.updater.pubkey);
    assert.match(text(branded, "src-tauri/src/reset.rs"), new RegExp(`BUNDLE_IDENTIFIER: &str = "${brand.identifier}"`));
    assert.match(text(branded, "src-tauri/Cargo.toml"), new RegExp(`repository = "${brand.repository}"`));
    const policy = text(branded, "src-tauri/src/policy.rs");
    assert.ok(policy.includes(`${brand.name}\\policy.json`));
    assert.ok(!policy.includes("io.rebost.desktop"));
  });

  it("keeps the pinned engine downloads untouched", () => {
    const urls = (files) => text(files, "src-tauri/src/engine/pin.rs").match(/https:\/\/[^"]+/g);
    assert.deepEqual(urls(branded), urls(source));
  });

  it("uses one version everywhere", () => {
    assert.equal(json(branded, "package.json").version, brand.version);
    assert.equal(json(branded, "src-tauri/tauri.conf.json").version, brand.version);
    assert.match(text(branded, "src-tauri/Cargo.toml"), new RegExp(`^version = "${brand.version}"`, "m"));
    assert.match(text(branded, "src-tauri/Cargo.lock"), new RegExp(`name = "rebost"\\nversion = "${brand.version}"`));
  });

  it("downloads updates from our tags, which cannot collide with upstream's", () => {
    assert.match(text(branded, "scripts/latest-json.mjs"), /releases\/download\/edu-v\$\{version\}/);
  });

  it("ships the upstream license and credits Frontierz in About", () => {
    const legal = text(branded, "src-tauri/resources/legal/REBOST-LICENSE.txt");
    assert.match(legal, /Copyright \(c\) 2026 Frontierz/);
    assert.ok(branded.has("src-tauri/resources/legal/THIRD-PARTY-NOTICES.md"));
    assert.ok(json(branded, "src-tauri/tauri.conf.json").bundle.resources.includes("resources/legal/"));
    assert.match(json(branded, "locales/es.json").about.basedOn, /Rebost.*Frontierz/);
    assert.match(text(branded, "src/lib/views/AboutWindow.svelte"), /about\.basedOn/);
  });

  it("replaces every image that identifies Rebost or has no known license", () => {
    const images = [...source.keys()].filter((name) => /^src\/assets\/.*\.(png|jpg|webp)$/.test(name));
    assert.ok(images.length > 20);
    for (const name of images) assert.ok(!branded.get(name).equals(source.get(name)), name);
  });

  it("adds the teacher pack to every catalog", () => {
    for (const name of [...branded.keys()].filter((file) => /^locales\/\w+\.json$/.test(file))) {
      const catalog = json(branded, name);
      assert.ok(catalog.recipes.packs.teaching.name, name);
      for (const id of brand.pack.recipes.map((recipe) => recipe.id)) {
        assert.ok(catalog.defaults.recipes[id].prompt, `${name} ${id}`);
      }
    }
    assert.match(text(branded, "src-tauri/src/recipes.rs"), /id: "teaching"/);
  });

  it("keeps button text readable on the brand color", () => {
    const channel = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    const light = (hex) =>
      [1, 3, 5].reduce(
        (sum, at, i) => sum + [0.2126, 0.7152, 0.0722][i] * channel(parseInt(hex.slice(at, at + 2), 16) / 255),
        0,
      );
    const ratio = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    const { theme, dark } = brand.colors;
    assert.ok(ratio("#0f0b0a", theme["navy-500"]) >= 4.5);
    assert.ok(ratio("#0f0b0a", theme["navy-600"]) >= 4.5);
    assert.ok(ratio(theme["navy-800"], theme["navy-100"]) >= 4.5);
    assert.ok(ratio(theme["ready-ink"], theme.ready) >= 4.5);
    assert.ok(ratio(dark["ink-soft"], dark.surface) >= 4.5);
  });

  it("tests an app with data of its own, never the installed one's", () => {
    const e2e = e2eBrand(brand);
    const conf = json(applyBrand(source, e2e), "src-tauri/tauri.conf.json");
    assert.equal(conf.identifier, `${brand.identifier}.e2e`);
    assert.equal(conf.mainBinaryName, `${brand.slug}-e2e`);
    assert.equal(conf.productName, brand.name);
  });

  it("keeps the universal installer script valid with a name that has spaces", () => {
    const script = text(branded, "src-tauri/windows/universal.nsi");
    assert.ok(script.includes(`/oname=${brand.fileName}-setup.exe`));
    assert.doesNotMatch(script, /\/oname=\S* \S*-setup\.exe/);
  });

  it("signs every Windows file with our name", () => {
    for (const [name, content] of branded) {
      if (/^scripts\/.*\.ps1$/.test(name)) assert.doesNotMatch(content.toString(), /-d"?,? "?Rebost/, name);
    }
  });

  it("refuses a version line whose What's New is upstream's", () => {
    assert.throws(() => applyBrand(source, { ...brand, version: "1.7.0" }), /1\.7.*What's New/);
  });

  it("fails when upstream moves something a rule depends on", () => {
    const moved = new Map(source);
    moved.set("src-tauri/src/reset.rs", Buffer.from("// moved"));
    assert.throws(() => applyBrand(moved, brand), /reset\.rs/);
  });

  it("refuses a release without its own updater key", () => {
    assert.throws(() => applyBrand(source, { ...brand, updaterPubkey: null }, { release: true }), /updaterPubkey/);
  });
});

describe("output folder", () => {
  let out;
  before(async () => (out = await mkdtemp(path.join(tmpdir(), "brand-test-"))));
  after(() => rm(out, { recursive: true, force: true }));

  it("writes only changes, removes stale files and keeps build output", async () => {
    await writeTree(new Map([["a.txt", Buffer.from("1")], ["b.txt", Buffer.from("1")]]), out);
    await writeFile(path.join(out, "built.bin"), "x");
    const first = (await stat(path.join(out, "a.txt"))).mtimeMs;
    await writeTree(new Map([["a.txt", Buffer.from("1")]]), out);
    assert.equal((await stat(path.join(out, "a.txt"))).mtimeMs, first);
    await assert.rejects(stat(path.join(out, "b.txt")));
    assert.equal(await readFile(path.join(out, "built.bin"), "utf8"), "x");
  });

  it("is its own Git root, so tools do not skip it as an ignored folder", async () => {
    await writeTree(new Map([["a.txt", Buffer.from("1")]]), out);
    assert.ok((await stat(path.join(out, ".git"))).isDirectory());
  });

  it("refuses a folder it did not create", async () => {
    const other = await mkdtemp(path.join(tmpdir(), "brand-other-"));
    await writeFile(path.join(other, "mine.txt"), "keep");
    await assert.rejects(writeTree(new Map(), other), /not a brand output folder/);
    await rm(other, { recursive: true, force: true });
  });
});
