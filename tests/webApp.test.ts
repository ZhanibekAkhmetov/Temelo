/// <reference types="node" />
// Node's own types (node:test, node:assert) for the type check; see
// geometry.desktop.test.ts.

/**
 * The release review (milestone 14.8): what makes the web app stand in for an
 * iPhone app, and what keeps the phone and the web one app rather than two.
 *
 * Like the architecture suite, this reads files. What it guards are decisions
 * a later edit could undo in a line without any behaviour test noticing: one
 * menu drawn in two places, a page shell an iPhone can install, icons that are
 * the sizes they claim, no dead or missing translations, and development tools
 * that a release cannot reach. How any of it looks is the screenshot pass's
 * business, recorded in docs/ROADMAP.md, 14.8.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

const ROOT = process.cwd();
const read = (...parts: string[]) => readFileSync(join(ROOT, ...parts), "utf8");
/** The text without comments, so prose explaining a rule cannot satisfy or break it. */
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

function sourceFiles(directory: string): { path: string; source: string }[] {
  const files: { path: string; source: string }[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry.name)) files.push({ path: relative(ROOT, full).replace(/\\/g, "/"), source: readFileSync(full, "utf8") });
    }
  };
  walk(join(ROOT, directory));
  return files;
}

/** A PNG's pixel size, from its header. */
function pngSize(...parts: string[]): { width: number; height: number } {
  const bytes = readFileSync(join(ROOT, ...parts));
  assert.equal(bytes.toString("ascii", 1, 4), "PNG", `${parts.join("/")} is not a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("one app menu, on the phone and on the desktop", () => {
  it("the desktop sidebar and the phone drawer both draw the same menu", () => {
    for (const file of ["src/features/desktop/DesktopSidebar.tsx", "src/features/menu/MenuDrawer.tsx"]) {
      const source = code(read(file));
      assert.match(source, /from "@\/features\/menu\/AppMenu"/, file);
      assert.match(source, /<AppMenu\b/, file);
    }
  });

  it("the week opens the drawer from its menu button, on every layout that has no sidebar", () => {
    const screen = code(read("src", "app", "timetable.tsx"));
    assert.match(screen, /<MenuDrawer\b/);
    assert.match(screen, /<DesktopSidebar\b/);
    assert.doesNotMatch(screen, /router\.push\("\/settings"\)/);
  });

  it("there is no second settings screen to drift from the menu", () => {
    assert.equal(existsSync(join(ROOT, "src", "app", "settings.tsx")), false);
    for (const { path, source } of sourceFiles("src")) assert.doesNotMatch(code(source), /["']\/settings["']/, path);
  });

  it("development tools are drawn only in a development build, and their route sends a release home", () => {
    assert.match(code(read("src", "features", "menu", "AppMenu.tsx")), /__DEV__ \? <FooterLink[^]*?"\/developer"/);
    assert.match(code(read("src", "app", "developer.tsx")), /if \(!__DEV__\) return <Redirect href="\/" \/>/);
  });
});

describe("a page opened from its own address", () => {
  it("never has a dead back arrow: routes go back through goBack, which falls back to a parent", () => {
    for (const { path, source } of sourceFiles("src/app")) assert.doesNotMatch(code(source), /router\.back\(\)/, path);
    assert.match(code(read("src", "components", "goBack.ts")), /router\.canGoBack\(\)[^]*router\.replace\(parent\)/);
  });
});

describe("the web page shell", () => {
  const html = code(read("src", "app", "+html.tsx"));

  it("lets a notched iPhone report its safe area", () => {
    assert.match(html, /name="viewport" content="[^"]*viewport-fit=cover/);
  });

  it("can be added to a home screen and opens full screen", () => {
    assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
    assert.match(html, /rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png"/);
    assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
    const manifest = JSON.parse(read("public", "manifest.webmanifest")) as {
      name: string;
      display: string;
      start_url: string;
      icons: { src: string; sizes: string; purpose: string }[];
    };
    assert.equal(manifest.name, "Temelo");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/");
    assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"), "a maskable icon for Android's home screen");
    for (const icon of manifest.icons) {
      const [width, height] = icon.sizes.split("x").map(Number);
      assert.deepEqual(pngSize("public", ...icon.src.split("/").filter(Boolean)), { width, height }, icon.src);
    }
    assert.deepEqual(pngSize("public", "icons", "apple-touch-icon.png"), { width: 180, height: 180 });
  });

  it("has a title before the app has started, outside the gate that waits for storage", () => {
    const layout = code(read("src", "app", "_layout.tsx"));
    assert.ok(layout.indexOf("<DocumentTitle />") > -1 && layout.indexOf("<DocumentTitle />") < layout.indexOf("<BootGate>"));
  });

  it("answers an unknown address with its own page, and publishes no route list", () => {
    assert.match(code(read("src", "app", "+not-found.tsx")), /NotFoundScreen/);
    assert.match(code(read("src", "app", "_sitemap.tsx")), /<Redirect href="\/" \/>/);
  });
});

describe("translations", () => {
  const keysOf = (language: string) =>
    [...read("src", "i18n", "translations", `${language}.ts`).matchAll(/^\s*"([a-zA-Z0-9_.]+)":/gm)].map((match) => match[1]);
  const english = keysOf("en");

  it("every language has exactly the English keys", () => {
    for (const language of ["ru", "de"]) assert.deepEqual([...keysOf(language)].sort(), [...english].sort(), language);
  });

  it("every key is used somewhere, so a removed screen leaves no strings behind", () => {
    const corpus = sourceFiles("src")
      .filter(({ path }) => !path.includes("/translations/"))
      .map(({ source }) => source)
      .join("\n");
    const unused = english.filter((key) => {
      if (corpus.includes(`"${key}"`)) return false;
      // A key built from its prefix at the call site, e.g. t(`errors.${kind}`).
      const prefix = key.slice(0, key.lastIndexOf(".") + 1);
      return !new RegExp("[`\"']" + prefix.replace(/\./g, "\\.") + "\\$\\{").test(corpus);
    });
    assert.deepEqual(unused, []);
  });
});
