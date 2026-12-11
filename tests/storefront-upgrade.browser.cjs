const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const output = path.resolve(__dirname, process.env.UPGRADE_OUTPUT || "test-results/storefront-upgrade");
const config = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, "." + decodeURIComponent(new URL(req.url, "http://test").pathname).replace(/\/$/, "/index.html"));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
  for (const header of config.headers[0].headers) res.setHeader(header.key, header.value);
  res.end(file === path.join(root, "store-firebase.js") ? fakeStore : fs.readFileSync(file));
});
const fakeStore = `class Store {
  async init(cb) {
    this.ready = true; this.callback = cb;
    const data = structuredClone(window.BarrioShared.DEFAULTS);
    data.horario = { abre: '00:00', cierra: '23:59' }; data.cerradaManual = false;
    data.cat = [{n:'Mora',c:'#9b3fd6'},{n:'Limón',c:'#b8e61f',l:true},{n:'Coco',c:'#f2e6cc'}];
    data.dias = Object.fromEntries(Array.from({length:7},(_,day)=>[day,['Mora','Limón','Coco']]));
    data.promos = Object.fromEntries(Object.keys(data.promos).map(day=>[day,false]));
    data.bebidas = [{n:'Gaseosa',p:3000,icon:'Vaso'}];
    data.combos = [{n:'Combo parche',d:'Dos productos',p:20000,items:[],color:'#ae72f1'}];
    data.categoryColors = {bebidas:'#23d5ab'};
    data.maps = 'https://maps.google.com/?q=Monteria'; this.menu = data;
    setTimeout(()=>cb(data),40); return this;
  }
  time() { return '2026-12-10T18:00:00.000Z'; }
  async createOrder(order) {
    window.__attempts = (window.__attempts || 0) + 1;
    await new Promise(resolve=>setTimeout(resolve,150));
    if (window.__saveError) throw {code:'unavailable'};
    await window.recordTestOrder(JSON.parse(JSON.stringify(order)));
    return 'audit-order-123456789012345';
  }
  async createCatalogOrder(items, quote, customer, options) {
    const response = await fetch('/api/catalog-order', { method:'POST', headers:{'Content-Type': 'application/json'},
      body: JSON.stringify({items, quote, customer, ...options}) });
    return response.json();
  }
  watchTracking(id, cb) {
    const table = id.startsWith('qr-');
    const emit = (estado) => cb(table ? {estado, tipo:'local_qr', mesa:{label:'7',kind:'mesa'}} : {estado, tipo:'domicilio', nombreCorto:'Prueba'});
    emit('Nuevo'); window.__advanceTracking = emit;
    return ()=>{ delete window.__advanceTracking; };
  }
}`;
async function screenshot(page, name) { await page.screenshot({ path: path.join(output, name + ".jpg"), type: "jpeg", quality: 78 }); }
async function main() {
  fs.mkdirSync(output, { recursive: true });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true });
  const orders = [];
  const report = [];
  try {
    for (const [width, height] of (process.env.UPGRADE_ONLY === "offline" ? [] : [[360,640],[390,844],[768,1024],[1366,768],[1440,900],[1920,1080],[844,390]])) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: width <= 768, hasTouch: width <= 768, serviceWorkers: "block" });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.exposeFunction("recordTestOrder", order => orders.push(order));
      await page.route("**/store-firebase.js", route => route.fulfill({ contentType: "text/javascript", body: fakeStore }));
      let messageUrl = "";
      await page.route("https://api.whatsapp.com/**", route => {
        messageUrl = route.request().url();
        return route.fulfill({ contentType: "text/html", body: "<p>WhatsApp interceptado: no se envió ningún mensaje.</p>" });
      });
      await page.addInitScript(() => {
        sessionStorage.setItem("barrioice_intro_session", "1");
        window.__geoMode = "denied";
        window.__geoCalls = 0;
        Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
          getCurrentPosition(ok, fail) {
            window.__geoCalls++;
            window.__geoPending = { ok, fail };
            if (window.__geoMode === "pending") return;
            queueMicrotask(() => window.__geoMode === "success" ? ok({ coords: { latitude: 8.75, longitude: -75.88, accuracy: 20 } }) : fail({ code: window.__geoMode === "timeout" ? 3 : 1 }));
          }
        } });
      });
      const response = await page.goto(`http://127.0.0.1:${server.address().port}/?e2e=1`, { waitUntil: "networkidle" });
      assert.match(response.headers()["permissions-policy"], /geolocation=\(self\)/);
      await page.waitForFunction(() => !!window.__barrio && document.querySelectorAll("#flavors .flavor").length === 3);
      if (await page.locator("#biAgeGate[open]").count()) await page.locator("#ageYes").click();
      await page.waitForTimeout(750);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}: horizontal overflow`);
      assert.equal(await page.evaluate(() => window.__geoCalls), 0);
      const logo = await page.locator('.hero-logo').boundingBox();
      assert.ok(logo.height > 430 && logo.width >= (width <= 600 ? width * .7 : 270), `${width}: the original large logo must remain prominent`);
      assert.equal(await page.locator('#heroStage .frozen-cup, #heroStage .hero-products').count(), 0, 'No added drinks underneath the logo');
      assert.match(await page.locator('.hero-logo').getAttribute('src'), /\/logo-dark\.webp$/);
      await screenshot(page, `${width}x${height}-inicio`);
      if ([360, 1366].includes(width)) {
        const nav = page.locator("#storeNav");
        const toggle = page.locator("#storeNavToggle");
        const compact = width < 940;
        assert.equal(await nav.isVisible(), !compact);
        if (compact) {
          await toggle.click();
          assert.equal(await toggle.getAttribute("aria-expanded"), "true");
          await nav.getByRole("link", { name: "Sedes" }).focus();
          await page.keyboard.press("Escape");
          assert.equal(await nav.isVisible(), false);
          assert.equal(await toggle.evaluate(node => node === document.activeElement), true);
          await toggle.click();
        }
        assert.equal(await nav.locator('[aria-current="page"]').innerText(), "Home");
        await nav.getByRole("link", { name: "Sedes" }).click();
        await page.waitForURL((url) => url.hash === "#sedes");
        await page.locator("#locationsEmpty").waitFor();
        assert.equal(await page.locator(".hero-logo").isVisible(), false);
        assert.equal(await page.locator("#catalogo").isVisible(), false);
        assert.equal(await page.locator("#locationsTitle").evaluate(node => node === document.activeElement), true);
        await page.goBack();
        await page.locator(".hero-logo").waitFor();
        assert.equal(await nav.locator('[aria-current="page"]').textContent(), "Home");
        if (compact) await toggle.click();
        await nav.getByRole("link", { name: "Eventos" }).click();
        await page.locator("#eventsEmpty").waitFor();
        await page.locator("#storeHeader .brand").click();
        await page.locator(".hero-logo").waitFor();
      }
      await page.locator('.hero a[href="#catalogo"]').click();
      await page.locator("#catalogSearch").waitFor();
      await page.locator("#catalogSearch").fill("limon");
      assert.equal(await page.locator("#flavors .flavor:visible").count(), 1);
      await page.locator("#clearSearch").click();
      await page.locator('[data-category="drinks"]').click();
      assert.equal(await page.locator("#sabores").isVisible(), false);
      assert.equal(await page.locator("#drinks .drink:visible").count(), 1);
      await page.locator('[data-category="all"]').click();
      await page.locator("#catalogSearch").fill("zzsinresultado");
      assert.match(await page.locator("#catalogResults").innerText(), /No encontramos/);
      await page.locator("#clearSearch").click();
      await page.locator("#surpriseProduct").click();
      assert.equal(await page.evaluate(() => window.__barrio.cart.length), 0, "Surprise must not add automatically");
      assert.equal(await page.locator("#surpriseCard article").count(), 1);
      await page.locator("#closeSurprise").click();
      await page.locator("#catalogo").evaluate(node => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await page.waitForTimeout(650);
      await screenshot(page, `${width}x${height}-catalogo`);
      await page.locator("#sabores").evaluate(node => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await page.waitForTimeout(650);
      await screenshot(page, `${width}x${height}-sabores`);
      await page.locator('#flavors [data-flavor="Mora"][data-size="0"]').click();
      assert.equal(await page.locator('#flavors [data-flavor="Mora"][data-size="0"]').evaluate(node => node.classList.contains("on")), true);
      assert.equal(await page.locator("#fab").getAttribute("hidden"), null);
      await page.locator("#cartTop").click();
      await page.waitForFunction(() => {
        const box = document.getElementById("send").getBoundingClientRect();
        return box.top >= 0 && box.bottom <= innerHeight + 1;
      });
      assert.equal(await page.locator("#lines > .cart-line > .frozen-cup").count(), 1, "Cart artwork survives the final redraw");
      const dock = await page.locator("#send").boundingBox();
      assert.ok(dock.y >= 0 && dock.y + dock.height <= height + 1, `${width}: send button outside viewport`);
      await page.locator('#lines [data-d="1"]').click();
      assert.equal(await page.locator("#cartTop .count").innerText(), "2");
      await page.locator('#lines [data-d="-1"]').click();
      await page.locator("#delivery").selectOption("recoger");
      assert.equal(await page.locator("#addressBox").isVisible(), false);
      assert.equal(await page.locator("#deliveryTotalNote").isVisible(), false);
      await page.locator("#delivery").selectOption("domicilio");
      await screenshot(page, `${width}x${height}-pedido`);
      if (width === 390) {
        await page.locator("#useLocation").click();
        assert.match(await page.locator("#locationStatus").innerText(), /permiso/);
        await page.locator("#name").fill("Prueba de auditoría");
        await page.locator("#phone").fill("3000000000");
        await page.locator("#address").fill("Dirección de prueba");
        await page.locator("#neighborhood").fill("Barrio de prueba");
        await page.locator("#payment").selectOption("Nequi");
        await page.evaluate(() => { window.__saveError = true; });
        await page.locator("#send").click();
        await page.waitForFunction(() => document.getElementById("checkoutError").textContent.includes("Firebase"));
        assert.equal(await page.locator("#send").isEnabled(), true);
        await page.evaluate(() => { window.__saveError = false; window.__geoMode = "success"; });
        await page.locator("#useLocation").click();
        assert.equal(await page.locator("#locationMap").getAttribute("href"), "https://www.google.com/maps?q=8.75,-75.88");
        await screenshot(page, "390x844-ubicacion");
        const before = orders.length;
        await page.evaluate(() => {
          document.getElementById("checkout").requestSubmit();
          document.getElementById("checkout").requestSubmit();
        });
        await page.waitForURL("https://api.whatsapp.com/**");
        assert.equal(orders.length, before + 1, "Double submit must save once");
        const message = new URL(messageUrl).searchParams.get("text");
        assert.match(message, /https:\/\/www\.google\.com\/maps\?q=8.75,-75.88/);
        assert.match(message, /Dirección de prueba · Barrio de prueba/);
        assert.match(message, /Seguimiento:/);
        assert.match(messageUrl, /%F0%9F/);
        assert.equal(decodeURIComponent(messageUrl.split("&text=")[1]), message);
        assert.deepEqual(Object.keys(orders.at(-1).entrega).sort(), ["direccion", "referencia", "tipo"]);
        assert.doesNotMatch(JSON.stringify(orders.at(-1)), /8\.75|-75\.88|latitude|longitude/);
      } else {
        await page.locator("#clearCart").click();
        await page.locator('#clearCartDialog [value="cancel"]').click();
        assert.equal(await page.locator("#cartTop .count").innerText(), "1");
        await page.locator("#clearCart").click();
        await page.locator("#confirmClearCart").click();
        await page.waitForFunction(() => !document.getElementById("sheet").classList.contains("open"));
        assert.equal(await page.locator("#cartTop .count").innerText(), "0");
      }
      if (width === 360) {
        const mora = page.locator('#flavors .flavor').filter({ has: page.getByRole("heading", { name: "Mora", exact: true }) });
        const coco = page.locator('#flavors .flavor').filter({ has: page.getByRole("heading", { name: "Coco", exact: true }) });
        const drink = page.locator("#drinks .drink");
        const combo = page.locator("#combos .combo");
        assert.equal(await mora.locator(".selection-badge").isVisible(), false);
        await mora.locator(".half-trigger").click();
        await page.locator("#halfFlavorB").selectOption("Coco");
        await page.locator("#halfAdd").click();
        assert.equal(await mora.locator(".selection-badge").isVisible(), true);
        assert.equal(await coco.locator(".selection-badge").isVisible(), true);
        assert.equal(await coco.locator(".size.on").count(), 1);
        await drink.locator("[data-drink]").click();
        await combo.locator("[data-combo]").click();
        assert.equal(await drink.evaluate(node => node.style.getPropertyValue("--flavor")), "#23d5ab");
        assert.equal(await combo.evaluate(node => node.style.getPropertyValue("--flavor")), "#ae72f1");
        const redraw = () => page.evaluate(() => window.__barrio.render());
        await redraw();
        assert.equal(await page.locator("#flavors .picked, #drinks .picked, #combos .picked").count(), 4);
        await page.locator("#cartTop").click();
        await page.locator('#lines [data-d="-1"]').first().click();
        assert.equal(await page.locator("#flavors .picked").count(), 0);
        await page.locator("#clearCart").click();
        await page.locator("#confirmClearCart").click();
        await page.waitForFunction(() => !document.querySelector(".picked"));
        await page.emulateMedia({ reducedMotion: "reduce" });
        await mora.locator('[data-size="0"]').click();
        assert.equal(await mora.locator(".selection-badge i").evaluate(node => getComputedStyle(node).animationName), "none");
        assert.equal(await page.locator("#cartTop").evaluate(node => node.getAnimations().length), 0);
      }
      assert.deepEqual(errors, [], `${width}: page errors`);
      assert.doesNotMatch(JSON.stringify(await context.storageState()), /8\.75|-75\.88|latitude|longitude/, "Coordinates must not enter storage");
      report.push({ viewport: `${width}x${height}`, result: "PASS", errors });
      console.log(`PASS ${width}x${height}: layout, search, filters, surprise, quantities, delivery, checkout dock`);
      await context.close();
    }
    if (process.env.UPGRADE_ONLY !== "offline") {
    const minor = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await minor.addInitScript(() => sessionStorage.setItem("barrioice_intro_session", "1"));
    const minorPage = await minor.newPage();
    await minorPage.goto(`http://127.0.0.1:${server.address().port}/`);
    await minorPage.locator("#biAgeGate[open]").waitFor();
    await minorPage.keyboard.press("Escape");
    assert.equal(await minorPage.locator("#biAgeGate").evaluate(node => node.open), true);
    await minorPage.locator("#ageNo").click();
    assert.equal(await minorPage.locator("html").evaluate(node => node.classList.contains("bi-x-age-blocked")), true);
    await minor.close();
    console.log("PASS age gate: Escape blocked and minor cannot enter");

    const extra = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block", reducedMotion: "reduce" });
    await extra.addInitScript(() => sessionStorage.setItem("barrioice_intro_session", "1"));
    const page = await extra.newPage();
    const extraErrors = [];
    page.on("pageerror", error => extraErrors.push(error.message));
    await page.exposeFunction("recordTestOrder", order => orders.push(order));
    let gpsOnlyMessage = "";
    await page.route("https://api.whatsapp.com/**", route => {
      gpsOnlyMessage = new URL(route.request().url()).searchParams.get("text");
      return route.fulfill({ contentType: "text/html", body: "<p>Mensaje interceptado.</p>" });
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator("#biAgeGate[open]").waitFor();
    await page.locator("#ageYes").click();
    assert.equal(await page.locator("#biAgeGate").count(), 0);
    await page.goto(`http://127.0.0.1:${server.address().port}/?e2e=1`);
    await page.waitForFunction(() => !!window.__barrio && document.querySelectorAll("#flavors .flavor").length === 3);
    assert.equal(await page.locator(".hero-logo").evaluate(node => getComputedStyle(node).animationName), "none");
    await page.locator("#storeNavToggle").click();
    await page.locator('#storeNav a[href="#carta"]').click();
    await page.locator("#catalogSearch").fill("limon");
    await page.evaluate(() => { window.__barrio.menu.cat[1].active = false; window.__barrio.render(); });
    assert.equal(await page.locator("#flavors .flavor:visible").count(), 0);
    await page.evaluate(() => { window.__barrio.menu.cat[1].active = true; window.__barrio.render(); });
    assert.equal(await page.locator("#flavors .flavor:visible").count(), 1);
    await page.locator("#clearSearch").click();
    await page.evaluate(() => {
      window.__barrio.menu.combos = [];
      for (const key of Object.keys(window.__barrio.menu.promos)) window.__barrio.menu.promos[key] = true;
      window.__barrio.render();
    });
    assert.equal(await page.locator("#combosSection").isVisible(), false);
    await page.locator("#storeNavToggle").click();
    await page.locator('#storeNav a[href="#inicio"]').click();
    await page.locator("#campaignSection").waitFor();
    await page.evaluate(() => {
      for (const key of Object.keys(window.__barrio.menu.promos)) window.__barrio.menu.promos[key] = false;
      window.__barrio.render();
    });
    assert.equal(await page.locator("#campaignSection").isVisible(), false);
    await page.locator("#storeNavToggle").click();
    await page.locator('#storeNav a[href="#carta"]').click();
    await page.locator('#flavors [data-flavor="Limón"][data-size="0"]').click();
    await page.locator("#cartTop").click();
    await page.locator("#name").fill("Prueba GPS");
    await page.locator("#phone").fill("3000000000");
    await page.locator("#delivery").selectOption("recoger");
    await page.locator("#payment").selectOption("Bancolombia");
    await page.locator("#send").click();
    assert.match(await page.locator("#checkoutError").innerText(), /mayor de 18/);
    await page.locator("#age").check();
    await page.locator("#delivery").selectOption("domicilio");
    await page.evaluate(() => {
      Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition(ok, fail) { window.__pending = { ok, fail }; } } });
    });
    await page.locator("#useLocation").click();
    await page.locator("#delivery").selectOption("recoger");
    await page.evaluate(() => window.__pending.ok({ coords: { latitude: 8.75, longitude: -75.88, accuracy: 15 } }));
    assert.equal(await page.evaluate(() => window.BarrioDeliveryLocation.mapUrl()), "");
    await page.locator("#delivery").selectOption("domicilio");
    await page.locator("#useLocation").click();
    await page.evaluate(() => window.__pending.ok({ coords: { latitude: 8.75, longitude: -75.88, accuracy: 15 } }));
    await page.locator("#removeLocation").click();
    assert.equal(await page.evaluate(() => window.BarrioDeliveryLocation.mapUrl()), "");
    await page.locator("#useLocation").click();
    await page.evaluate(() => window.__pending.fail({ code: 3 }));
    assert.match(await page.locator("#locationStatus").innerText(), /tardó/);
    await page.locator("#useLocation").click();
    await page.evaluate(() => window.__pending.ok({ coords: { latitude: 8.75, longitude: -75.88, accuracy: 15 } }));
    await page.locator("#send").click();
    await page.waitForURL("https://api.whatsapp.com/**");
    assert.match(gpsOnlyMessage, /Ubicación compartida por WhatsApp/);
    assert.match(gpsOnlyMessage, /https:\/\/www\.google\.com\/maps\?q=8.75,-75.88/);
    assert.match(gpsOnlyMessage, /\+18/);
    assert.match(gpsOnlyMessage, /Bancolombia/);
    assert.doesNotMatch(JSON.stringify(await extra.storageState()), /8\.75|-75\.88|latitude|longitude/);
    assert.deepEqual(extraErrors, []);
    const deepLink = await browser.newPage({ serviceWorkers: "block", reducedMotion: "reduce" });
    await deepLink.addInitScript(() => sessionStorage.setItem("barrioice_intro_session", "1"));
    await deepLink.route("**/store-firebase.js", (route) => route.fulfill({
      contentType: "text/javascript", body: fakeStore.replace("setTimeout(()=>cb(data),40)",
        'data.siteNavigation = [{id:"home",active:false},{id:"carta",active:false}]; setTimeout(()=>cb(data),300)'),
    }));
    await deepLink.goto(`http://127.0.0.1:${server.address().port}/?e2e=1#sabores`, { waitUntil: "domcontentloaded" });
    assert.equal(await deepLink.locator("#catalogo").isVisible(), false, "A direct disabled route must not flash its contents");
    await deepLink.waitForURL((url) => url.hash === "#inicio");
    assert.equal(await deepLink.locator("#homeFallback").isVisible(), true);
    assert.equal(await deepLink.locator(".hero-logo").isVisible(), false);
    assert.equal(await deepLink.locator("#cartTop").isDisabled(), true);
    assert.deepEqual(await deepLink.locator("#storeNav a").allTextContents(), ["Sedes", "Eventos"]);
    await deepLink.close();
    console.log("PASS realtime availability, promo visibility, reduced motion, +18, GPS-only and no coordinate persistence");

    const tablePage = await extra.newPage();
    const tableErrors = [], submissions = [];
    tablePage.on("pageerror", (error) => tableErrors.push(error.message));
    tablePage.on("request", (request) => { if (new URL(request.url()).hostname.includes("whatsapp")) tableErrors.push("El QR abrió WhatsApp"); });
    const validToken = "a".repeat(32);
    await tablePage.route("**/api/catalog-order*", async (route) => {
      if (route.request().method() === "GET") {
        const token = new URL(route.request().url()).searchParams.get("qr");
        return token === validToken ? route.fulfill({ json: { mesa: { id: "mesa-7", label: "7", kind: "mesa", sede: "" } } })
          : route.fulfill({ status: 404, json: { code: "invalid-table" } });
      }
      submissions.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { id: "qr-pedido-ficticio", canal: "local_qr" } });
    });
    const tableUrl = `http://127.0.0.1:${server.address().port}/?canal=local&mesa=mesa-7&qr=`;
    await tablePage.goto(tableUrl + "b".repeat(32) + "#carta");
    await tablePage.locator("#leaveTable").waitFor();
    assert.equal(await tablePage.locator("#send").isDisabled(), true);
    await tablePage.goto(tableUrl + validToken + "#carta");
    await tablePage.getByText("Estás en la mesa 7").waitFor();
    await tablePage.locator('#flavors [data-flavor="Mora"][data-size="0"]').click();
    await tablePage.locator("#cartTop").click();
    await tablePage.locator("#name").fill("Cliente QR");
    for (const field of ["phoneField", "deliveryField", "addressBox", "useLocation", "notesField", "cashBox"]) {
      assert.equal(await tablePage.locator("#" + field).isVisible(), false, field);
    }
    assert.deepEqual(await tablePage.locator("#payment option").allTextContents(), ["Caja", "Nequi", "Llaves Bre-B", "Bancolombia"]);
    await tablePage.locator("#send").click();
    await tablePage.locator("#tracking").waitFor();
    assert.equal(submissions.length, 1);
    assert.equal(submissions[0].canal, "local_qr");
    assert.equal(submissions[0].customer.method, "Caja");
    assert.equal(submissions[0].customer.phone, "");
    assert.equal(await tablePage.locator("#cartTop").isVisible(), false);
    assert.match(await tablePage.locator("#trackingCopy").innerText(), /Nuevo · Mesa 7/);
    await tablePage.evaluate(() => window.__advanceTracking("Preparando"));
    assert.equal(await tablePage.locator(".step.current span").innerText(), "Preparando");
    await tablePage.goBack();
    await tablePage.locator("#cartTop").waitFor();
    assert.deepEqual(tableErrors, []);
    await extra.close();
    console.log("PASS QR workflow on mobile: rejected invalid table, ordered in-app and tracked the order.");
    }

    const offline = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "allow" });
    await offline.addInitScript(() => sessionStorage.setItem("barrioice_intro_session", "1"));
    const offlinePage = await offline.newPage();
    await offlinePage.goto(`http://127.0.0.1:${server.address().port}/?e2e=1`);
    await offlinePage.evaluate(() => navigator.serviceWorker.ready);
    await offlinePage.waitForFunction(() => !!navigator.serviceWorker.controller);
    const cached = await offlinePage.evaluate(async () => !!(await caches.match("/assets/brand/logo-dark.webp")));
    assert.equal(cached, true, "Original logo must be cached");
    await offline.setOffline(true);
    await offlinePage.reload({ waitUntil: "domcontentloaded" });
    await offlinePage.waitForFunction(() => !!window.__barrio && document.querySelectorAll("#flavors .flavor").length === 3);
    assert.equal(await offlinePage.locator(".hero-logo").evaluate(node => node.complete && node.naturalWidth > 1), true);
    await offlinePage.locator('.hero a[href="#catalogo"]').click();
    await offlinePage.locator('#flavors [data-flavor="Mora"][data-size="0"]').click();
    await offlinePage.locator("#cartTop").click();
    await offlinePage.locator("#name").fill("Prueba sin conexión");
    await offlinePage.locator("#phone").fill("3000000000");
    await offlinePage.locator("#delivery").selectOption("recoger");
    await offlinePage.locator("#payment").selectOption("Nequi");
    // BrowserContext.setOffline blocks requests but this Chromium build keeps
    // navigator.onLine true after a worker-served navigation. Simulate the OS signal separately.
    await offlinePage.evaluate(() => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false }));
    assert.equal(await offlinePage.evaluate(() => navigator.onLine), false);
    await offlinePage.waitForFunction(() => typeof document.getElementById("checkout").onsubmit === "function");
    await offlinePage.locator("#send").click();
    await offlinePage.waitForFunction(() => document.getElementById("checkoutError").textContent.length > 0);
    assert.match(await offlinePage.locator("#checkoutError").innerText(), /conexión/);
    await offline.close();
    console.log("PASS PWA shell and logo offline; order submission blocked without connection");
    fs.writeFileSync(path.join(output, "verification.json"), JSON.stringify({ report, simulatedOrders: orders.length, realWrites: 0 }, null, 2));
    console.log("Storefront upgrade OK; Firebase and WhatsApp intercepted, no real orders or messages.");
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
