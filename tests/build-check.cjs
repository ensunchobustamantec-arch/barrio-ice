const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const fixture = path.join(__dirname, "test-results/build-check");
for (const file of ["scripts/stamp-version.mjs", "sw.js", "admin/sw.js", "shared/menu-schema.js"]) {
  fs.mkdirSync(path.dirname(path.join(fixture, file)), { recursive: true });
  fs.copyFileSync(path.join(root, file), path.join(fixture, file));
}
const output = execFileSync(process.execPath, ["scripts/stamp-version.mjs"], {
  cwd: fixture, encoding: "utf8",
  env: { SystemRoot: process.env.SystemRoot, VERCEL_GIT_COMMIT_SHA: "audit123456789012345", BARRIO_APP_CHECK_SITE_KEY: "" },
});
assert.match(output, /BUILD_ID = audit12345/);
for (const file of ["sw.js", "admin/sw.js"]) {
  assert.doesNotMatch(fs.readFileSync(path.join(fixture, file), "utf8"), /__BUILD_ID__/);
  assert.match(fs.readFileSync(path.join(root, file), "utf8"), /__BUILD_ID__/, "Do not stamp the working tree");
}
const changed = ["storefront.js", "checkout.js", "motion.js", "cart-motion.js", "hero-scene.js", "frozen-ui.js", "delivery-location.js", "cart-actions.js", "catalog-tools.js", "product-motion.js", "campaigns.js", "shared/campaigns.js", "store-firebase.js", "intro.js", "sw.js", "admin/sw.js", "shared/site-pages.js", "site-navigation.js", "admin/site-settings.js", "shared/catalog.js", "storefront-catalog.js", "admin/catalog-editor.js", "api/catalog-order.js"];
for (const file of changed) new vm.Script(fs.readFileSync(path.join(root, file), "utf8"), { filename: file });
for (const file of ["order-mode.js", "shared/order-channels.js", "admin/admin.js", "admin/order-settings.js", "admin/campaign-editor.js", "api/catalog-photo.js",
  "admin/table-qr.js", "admin/kitchen.js", "server/firestore-rest.js", "server/table-orders.js",
  "brand-phrases.js", "shared/brand-phrases.js", "admin/brand-phrase-editor.js", "admin/accounting-core.js", "admin/accounting.js"]) {
  new vm.Script(fs.readFileSync(path.join(root, file), "utf8"), { filename: file });
}
for (const file of ["index.html", "admin/index.html"]) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  for (const match of html.matchAll(/(?:src|href)="((?:\.\/|\/)[^"?#]+\.(?:js|css|webp))"/g)) {
    const asset = match[1].startsWith("/") ? path.join(root, match[1].slice(1))
      : path.join(root, path.dirname(file), match[1]);
    assert.ok(fs.existsSync(asset), "Missing asset: " + match[1]);
  }
}
for (const file of ["sw.js", "admin/sw.js"]) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const shell = source.slice(source.indexOf("const SHELL"), source.indexOf("];", source.indexOf("const SHELL")));
  for (const match of shell.matchAll(/"(\/[^"\n]*)"/g)) {
    const target = match[1].endsWith("/") ? match[1] + "index.html" : match[1];
    assert.ok(fs.existsSync(path.join(root, target.slice(1))), "Missing cached asset: " + target);
  }
}
console.log("Build OK: real Vercel stamp command, browser JS syntax, HTML assets and both worker caches.");
