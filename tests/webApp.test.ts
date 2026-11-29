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

  it("the days shown are one row of chips, in the menu and in setup alike", () => {
    for (const file of ["src/features/menu/AppMenu.tsx", "src/app/timetables/new-timetable.tsx"]) {
      const source = code(read(file));
      assert.match(source, /from "@\/components\/WeekdayChips"/, file);
      assert.match(source, /<WeekdayChips\b/, file);
    }
    assert.doesNotMatch(code(read("src", "features", "menu", "AppMenu.tsx")), /function WeekdayChips/);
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

describe("the hosted web app and server (milestone 14.9)", () => {
  /** The header block for one path in a Cloudflare `_headers` file. */
  function headerBlock(source: string, path: string): string {
    const lines = source.split(/\r?\n/).filter((line) => !line.trimStart().startsWith("#"));
    const start = lines.findIndex((line) => line.trim() === path);
    assert.ok(start >= 0, `no block for ${path}`);
    const block: string[] = [];
    for (const line of lines.slice(start + 1)) {
      if (!/^\s+\S/.test(line)) break;
      block.push(line.trim());
    }
    return block.join("\n");
  }

  it("isolates every page with headers Safari accepts, the same in development as on the host", () => {
    const all = headerBlock(read("public", "_headers"), "/*");
    assert.match(all, /^Cross-Origin-Opener-Policy: same-origin$/m);
    // Not `credentialless`: Safari ignores it, and the page would get no SharedArrayBuffer on an iPhone.
    assert.match(all, /^Cross-Origin-Embedder-Policy: require-corp$/m);
    const metro = code(read("metro.config.js"));
    assert.match(metro, /"Cross-Origin-Embedder-Policy", "require-corp"/);
    assert.match(metro, /"Cross-Origin-Opener-Policy", "same-origin"/);
  });

  it("serves the manifest as a manifest", () => {
    assert.match(
      headerBlock(read("public", "_headers"), "/manifest.webmanifest"),
      /^Content-Type: application\/manifest\+json$/m,
    );
  });

  it("answers every share link with the one exported share page, at the link's own address", () => {
    assert.ok(existsSync(join(ROOT, "src", "app", "shared", "[id].tsx")));
    const rules = read("public", "_redirects")
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.trimStart().startsWith("#"));
    // Percent-encoded: unencoded, the host redirects to the page and the id is lost.
    assert.deepEqual(rules, ["/shared/* /shared/%5Bid%5D 200"]);
  });

  it("deploys dist/ as the Worker the app's links and App Links name, with the app's own 404 page", () => {
    const wrangler = JSON.parse(
      read("wrangler.jsonc")
        .split(/\r?\n/)
        .filter((line) => !line.trimStart().startsWith("//"))
        .join("\n"),
    ) as { name: string; assets: { directory: string; not_found_handling: string } };
    assert.equal(wrangler.assets.directory, "./dist");
    assert.equal(wrangler.assets.not_found_handling, "404-page");
    const eas = JSON.parse(read("eas.json")) as { build: Record<string, { env?: Record<string, string> }> };
    for (const [profile, settings] of Object.entries(eas.build)) {
      const host = new URL(settings.env?.EXPO_PUBLIC_TEMELO_WEB_URL ?? "https://missing.invalid").hostname;
      assert.equal(host.split(".")[0], wrangler.name, `eas.json ${profile} points at another Worker`);
    }
    const scripts = (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts;
    assert.match(scripts["build:web"], /^expo export --platform web && /);
    assert.match(scripts["build:web"], /copyFileSync\('dist\/\+not-found\.html', 'dist\/404\.html'\)/);
  });

  const blueprintText = () => read("render.yaml").replace(/\r\n/g, "\n");

  it("checks the server's health on Render without waking its database", () => {
    const blueprint = blueprintText();
    assert.match(blueprint, /^\s+rootDir: server$/m);
    assert.match(blueprint, /^\s+plan: free$/m);
    assert.match(blueprint, /^\s+healthCheckPath: \/api\/health\/live$/m);
    assert.ok(existsSync(join(ROOT, "server", "Dockerfile")));
    const health = read("server", "src", "main", "java", "com", "zhanibekakhmetov", "temelo", "server", "health", "HealthController.java");
    const live = health.slice(health.indexOf('@GetMapping("/api/health/live")'));
    assert.ok(live.length < health.length, "the liveness mapping exists");
    assert.doesNotMatch(live.slice(0, live.indexOf("private boolean databaseReachable")), /dataSource|databaseReachable\(\)/);
  });

  it("release builds use the hosted server over https", () => {
    const eas = JSON.parse(read("eas.json")) as { build: Record<string, { env?: Record<string, string> }> };
    for (const profile of ["preview", "production"]) {
      const url = eas.build[profile]?.env?.EXPO_PUBLIC_TEMELO_SERVER_URL ?? "";
      assert.match(url, /^https:\/\/[^/]+$/, `${profile}: a release build refuses plain http, and wants no trailing slash`);
    }
  });

  it("a newer tab takes the app over, and the old one hands its database over before letting go", () => {
    const claim = code(read("src", "util", "storageClaim.web.ts"));
    // The old tab closes its database, then reloads: only unloading releases expo-sqlite's file handles.
    assert.match(claim, /await prepareHandover\(\)[^]*window\.location\.reload\(\)/);
    // The new tab opens the database only once the old tab's reloaded page says its files are free.
    assert.match(claim, /handover-done/);
    const state = code(read("src", "state", "AppStateContext.tsx"));
    assert.match(state, /const handOver = async \(\) => \{\s*const db = databaseRef\.current;\s*databaseRef\.current = null;[^]*?db\?\.closeAsync\(\)/);
    assert.match(state, /onStorageRequested\(handOver\)/);
  });

  it("keeps database passwords out of the repository", () => {
    const blueprint = blueprintText();
    for (const key of ["SPRING_DATASOURCE_URL", "SPRING_DATASOURCE_USERNAME", "SPRING_DATASOURCE_PASSWORD"]) {
      assert.match(blueprint, new RegExp(`- key: ${key}\\n\\s+sync: false`), key);
    }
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
