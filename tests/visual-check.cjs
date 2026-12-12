const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const output = path.resolve(__dirname, process.env.VISUAL_OUTPUT || "test-results/screenshots");
const saveScreenshots = process.env.VISUAL_SCREENSHOTS !== "0";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webmanifest": "application/manifest+json",
  ".rules": "text/plain",
};
const sampleMenu = {
  whatsapp: "573023489776",
  horarios: {},
  horario: {
    0: { abre: "00:00", cierra: "23:59" },
    1: { abre: "00:00", cierra: "23:59" },
    2: { abre: "00:00", cierra: "23:59" },
    3: { abre: "00:00", cierra: "23:59" },
    4: { abre: "00:00", cierra: "23:59" },
    5: { abre: "00:00", cierra: "23:59" },
    6: { abre: "00:00", cierra: "23:59" },
  },
  precios: {
    semana: [12000, 15000, 18000],
    jueves: [12000, 15000, 18000],
    finde: [8000, 12000, 15000],
  },
  promos: { lunes: true, martes: true, miercoles: true, jueves: true },
  cat: [
    { n: "Mora", c: "#9b3fd6" },
    { n: "Limón", c: "#b8e61f" },
    { n: "Maracuyá", c: "#ffb300" },
    { n: "Lulo", c: "#6fd13a" },
  ],
  dias: {
    0: ["Mora", "Limón", "Mango biche"],
    1: ["Mora", "Limón", "Maracuyá"],
    2: ["Mora", "Limón", "Maracuyá"],
    3: ["Mora", "Limón", "Maracuyá"],
    4: ["Mora", "Limón", "Maracuyá"],
    5: ["Mora", "Limón", "Maracuyá"],
    6: ["Mora", "Limón", "Maracuyá"],
  },
  agotados: {},
  bebidas: [{ n: "Gaseosa", p: 3000, icon: "Vaso" }],
  combos: [
    { n: "Combo parche", d: "2 granizados + gaseosa", p: 30000, items: [] },
  ],
};
const sampleOrders = [
  {
    id: "PEDIDO1",
    cliente: { nombre: "Ana Prueba", celular: "3001112233" },
    entrega: {
      tipo: "domicilio",
      direccion: "Cra 5 #10-20",
      referencia: "Casa azul",
    },
    pago: "Efectivo",
    conCuanto: 50000,
    subtotal: 36000,
    descuento: 18000,
    domicilio: 0,
    total: 18000,
    promo: "Promo 2x1",
    estado: "Nuevo",
    fecha: "2026-10-07",
    creadoEn: { toDate: () => new Date("2026-10-07T23:54:00Z") },
    items: [
      {
        n: "Granizado",
        s: "Grande",
        sabores: ["Mora"],
        p: 18000,
        q: 1,
        g: true,
        tipo: "granizado",
        regalo: false,
        promo: "",
        adulto: false,
      },
      {
        n: "Granizado",
        s: "Grande",
        sabores: ["Limón"],
        p: 0,
        q: 1,
        g: true,
        tipo: "granizado",
        regalo: true,
        promo: "Promo 2x1",
        adulto: false,
        ahorroUnitario: 18000,
      },
    ],
  },
  {
    id: "PEDIDO2",
    cliente: { nombre: "Cliente Cancelado", celular: "3002223344" },
    entrega: { tipo: "recoger" },
    pago: "Nequi",
    subtotal: 12000,
    descuento: 0,
    total: 12000,
    estado: "Cancelado",
    fecha: "2026-10-07",
    creadoEn: { toDate: () => new Date("2026-10-07T21:00:00Z") },
    items: [],
  },
];

function freezeDate() {
  const NativeDate = Date;
  const fixedTime = new NativeDate("2026-10-07T12:00:00-05:00").valueOf();
  class FixedDate extends NativeDate {
    constructor(...args) {
      super(...(args.length ? args : [fixedTime]));
    }
    static now() {
      return fixedTime;
    }
  }
  window.Date = FixedDate;
}

function firebaseStub(file) {
  if (file === "firebase-app.js")
    return "export function initializeApp(config){return {config};}";
  if (file === "firebase-auth.js")
    return `const listeners=[];let current=null;export function getAuth(){return {};}export function onAuthStateChanged(auth,cb){listeners.push(cb);setTimeout(()=>cb(current),0);return ()=>{};}export async function signInWithEmailAndPassword(auth,email){current={uid:"NDdEIdTQiqMS947ENRr7aEq1i6B3",email};listeners.forEach(cb=>cb(current));return {user:current};}export async function signOut(){current=null;listeners.forEach(cb=>cb(null));}`;
  if (file === "firebase-firestore.js")
    return `
      const menu = JSON.parse(localStorage.getItem("barrio-ice-visual-menu") || JSON.stringify(${JSON.stringify(sampleMenu)}));
      const orders = ${JSON.stringify(sampleOrders)};
      orders[0].creadoEn = { toDate: () => new Date("2026-10-07T23:54:00Z") };
      orders[1].creadoEn = { toDate: () => new Date("2026-10-07T21:00:00Z") };
      let nextId = 0;
      const saved = JSON.parse(localStorage.getItem("barrio-ice-visual-writes") || "[]");
      const tracking = Object.fromEntries(saved.filter((item) => item.path.startsWith("seguimiento/")).map((item) => [item.path, item.data]));
      export function getFirestore() { return {}; }
      export function collection(db, ...parts) { return { path: parts.join("/") }; }
      export function doc(dbOrCollection, ...parts) {
        if (!parts.length && dbOrCollection?.path === "pedidos") {
          nextId += 1;
          const id = "TESTORDER000000000000000000" + nextId;
          return { id, path: "pedidos/" + id };
        }
        const path = parts.join("/");
        return { id: parts.at(-1), path };
      }
      export function query(ref) { return { query: true, path: ref.path }; }
      export function orderBy() { return {}; }
      export function limit() { return {}; }
      export function where() { return {}; }
      export function onSnapshot(ref, callback) {
        if (ref.query) callback({ docs: (ref.path === "pedidos" ? orders : []).map((order) => ({ id: order.id, data: () => order })) });
        else if (ref.path === "tienda/menu") {
          callback({ exists: () => true, data: () => menu });
          const syncMenu = (event) => {
            if (event.key === "barrio-ice-visual-menu" && event.newValue)
              callback({ exists: () => true, data: () => JSON.parse(event.newValue) });
          };
          window.addEventListener("storage", syncMenu);
          return () => window.removeEventListener("storage", syncMenu);
        }
        else if (ref.path.startsWith("seguimiento/")) {
          const data = tracking[ref.path];
          callback({ exists: () => !!data, id: ref.id, data: () => data });
        } else callback({ exists: () => false });
        return () => {};
      }
      export function serverTimestamp() { return new Date(); }
      export function writeBatch() {
        const writes = [];
        return {
          set(ref, data) { writes.push({ path: ref.path, data }); },
          update(ref, data) { writes.push({ path: ref.path, data }); },
          delete(ref) { writes.push({ path: ref.path, delete: true }); },
          async commit() {
            const current = JSON.parse(localStorage.getItem("barrio-ice-visual-writes") || "[]");
            for (const write of writes) {
              if (write.path.startsWith("seguimiento/")) tracking[write.path] = write.data;
              if (write.path.startsWith("pedidos/") && !write.delete) orders.unshift({ id: write.path.split("/")[1], ...write.data });
              current.push(write);
            }
            localStorage.setItem("barrio-ice-visual-writes", JSON.stringify(current));
          },
        };
      }
      export async function addDoc() { return { id: "TEST123" }; }
      export async function setDoc(ref, data) {
        localStorage.setItem("barrio-ice-visual-menu", JSON.stringify(data));
      }
      export async function updateDoc() {}
      export async function getDoc(ref) { return { exists: () => !!tracking[ref.path], data: () => tracking[ref.path] }; }
    `;
  return "";
}

const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(
    new URL(request.url, "http://localhost").pathname,
  );
  const file = path.resolve(
    root,
    pathname === "/"
      ? "index.html"
      : pathname === "/admin/"
        ? "admin/index.html"
        : "." + pathname,
  );
  if (
    !file.startsWith(root + path.sep) &&
    file !== path.join(root, "index.html")
  ) {
    response.writeHead(403);
    response.end();
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, {
      "content-type": types[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    response.end(data);
  });
});

(async () => {
  await fs.promises.mkdir(output, { recursive: true });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : {}),
  });
  const errors = [];
  try {
    const interceptFirebase = async (page) => {
      await page.route("https://api.whatsapp.com/**", (route) => route.fulfill({
        status: 302, headers: { location: page.url() }, body: "",
      }));
      return page.route("https://www.gstatic.com/firebasejs/**", (route) => {
        const file = new URL(route.request().url()).pathname.split("/").pop();
        return route.fulfill({
          status: 200,
          contentType: "text/javascript",
          body: firebaseStub(file),
        });
      });
    };
    const address = "http://127.0.0.1:" + server.address().port;
    const workerSource = await fs.promises.readFile(
      path.join(root, "sw.js"),
      "utf8",
    );
    const shellMatch = workerSource.match(/const SHELL = \[([\s\S]*?)\];/);
    assert.ok(shellMatch, "el service worker debe declarar SHELL");
    const shellPaths = Array.from(
      shellMatch[1].matchAll(/["']([^"']+)["']/g),
      (match) => match[1],
    );
    assert.ok(shellPaths.length, "SHELL debe incluir al menos una ruta");
    for (const shellPath of shellPaths) {
      const response = await fetch(new URL(shellPath, address));
      assert.equal(
        response.status,
        200,
        `la ruta de SHELL debe responder 200: ${shellPath}`,
      );
    }
    const adminHtmlResponse = await fetch(new URL("/admin/", address));
    assert.equal(adminHtmlResponse.status, 200, "/admin/ debe abrir como página propia");
    const adminHtml = await adminHtmlResponse.text();
    assert.match(adminHtml, /\/admin\/manifest\.webmanifest/);
    assert.match(adminHtml, /\/admin\/admin\.js/);
    assert.match(adminHtml, /\/shared\/menu-schema\.js/);
    assert.doesNotMatch(
      adminHtml,
      /enhancements\.(?:js|css)|firebase-auth\.js|id="storefront"/,
      "el panel no debe descargar ni incluir la tienda",
    );
    for (const adminPath of [
      "/admin/admin.css",
      "/admin/admin.js",
      "/admin/manifest.webmanifest",
      "/admin/sw.js",
    ]) {
      const response = await fetch(new URL(adminPath, address));
      assert.equal(response.status, 200, `el recurso del panel debe responder 200: ${adminPath}`);
    }
    const compatibilityPage = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    await compatibilityPage.goto(address + "/?intro=0#admin", {
      waitUntil: "domcontentloaded",
    });
    await compatibilityPage.waitForURL("**/admin/", { timeout: 5000 });
    await compatibilityPage.close();
    const dimensions =
      process.env.VISUAL_QUICK === "1"
        ? [[390, 844]]
        : [
            [360, 640],
            [390, 844],
            [412, 915],
            [768, 1024],
            [1280, 900],
            [1366, 768],
            [1920, 1080],
            [1440, 900],
          ];
    for (const theme of ["dark"]) {
      for (const [width, height] of dimensions) {
        console.log("Tienda", theme, width + "x" + height);
        const page = await browser.newPage({
          viewport: { width, height },
          deviceScaleFactor: 1,
          serviceWorkers: "block",
        });
        await interceptFirebase(page);
        page.on("pageerror", (error) => errors.push(error.stack || error.message));
        await page.addInitScript(freezeDate);
        await page.addInitScript(
          (themeValue) =>
            localStorage.setItem(
              "barrio-ice-theme",
              JSON.stringify(themeValue),
            ),
          theme,
        );
        await page.goto(address + "/?e2e=1&intro=0", { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".flavor", { state: "attached" });
        assert.equal(await page.locator("#biXDropCountdown").count(), 0);
        const seo = await page.evaluate(() => {
          const structuredData = [
            ...document.querySelectorAll('script[type="application/ld+json"]'),
          ].map((node) => JSON.parse(node.textContent));
          return {
            title: document.title,
            canonical: document.querySelector('link[rel="canonical"]')?.href,
            ogUrlCount: document.querySelectorAll('meta[property="og:url"]')
              .length,
            h1Count: document.querySelectorAll("h1").length,
            shop: structuredData.find((node) => node["@type"] === "IceCreamShop"),
            faq: structuredData.find((node) => node["@type"] === "FAQPage"),
            genericCardsHidden: [
              document.getElementById("maps").closest("article").hidden,
              document.getElementById("instagram").closest("article").hidden,
              document.getElementById("footMaps").hidden,
              document.getElementById("footInsta").hidden,
            ],
          };
        });
        assert.equal(
          seo.title,
          "Barrio Ice · Granizados y bebidas frías en Montería",
        );
        assert.equal(seo.canonical, "https://barrio-ice.vercel.app/");
        assert.equal(seo.ogUrlCount, 1);
        assert.equal(seo.h1Count, 1);
        assert.equal(seo.shop.telephone, "+573023489776");
        assert.equal(seo.faq.mainEntity.length, 3);
        assert.deepEqual(seo.genericCardsHidden, [true, true, true, true]);
        await page.evaluate(() => {
          window.__barrio.menu.instagram = "https://instagram.com/";
          window.__barrio.menu.maps =
            "https://maps.google.com/?q=Montería%2C%20Colombia";
          window.__barrio.render();
        });
        assert.deepEqual(
          await page.evaluate(() => [
            document.getElementById("maps").closest("article").hidden,
            document.getElementById("instagram").closest("article").hidden,
            document.getElementById("footMaps").hidden,
            document.getElementById("footInsta").hidden,
            document.getElementById("footMaps").parentElement.hidden,
          ]),
          [true, true, true, true, true],
          "los enlaces genéricos de Instagram y ubicación deben ocultarse",
        );
        await page.waitForFunction(() => {
          const logo = document.querySelector(".brand img");
          return (
            logo?.complete &&
            logo.naturalWidth > 1 &&
            logo.currentSrc.includes("/assets/brand/")
          );
        });
        await page.waitForFunction(() => {
          const logo = document.querySelector(".hero-logo");
          return (
            logo?.complete &&
            logo.naturalWidth > 1 &&
            logo.currentSrc.includes("/assets/brand/")
          );
        });
        await page.evaluate(() => { window.__barrio.menu.theme = "navidad"; window.__barrio.render(); });
        assert.equal(await page.locator("html").getAttribute("data-theme"), "navidad");
        assert.equal(await page.locator(".bi-x-snow-layer span").count(), 54);
        assert.equal(await page.locator(".bi-x-season-banner").isVisible(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, "Navidad no debe desbordar la pantalla");
        if (saveScreenshots && (width === 390 || width === 1366)) await page.screenshot({ path: path.join(output, `navidad-${width}.png`) });
        await page.evaluate(() => { window.__barrio.menu.theme = "normal"; window.__barrio.render(); });
        assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
        assert.equal(await page.locator(".bi-x-christmas-scene").isVisible(), false);
        assert.equal(await page.locator(".bi-x-christmas-lights").isVisible(), false);
        if (width === 390 && theme === "dark") {
          const initialTransferBytes = await page.evaluate(() => {
            const origin = location.origin;
            const resources = performance
              .getEntriesByType("resource")
              .filter((entry) => new URL(entry.name).origin === origin);
            const navigation = performance.getEntriesByType("navigation")[0];
            return resources.reduce((total, entry) => total + entry.transferSize, 0) +
              (navigation?.transferSize || 0);
          });
          console.log("Transferencia inicial sin fuentes/Firebase:", initialTransferBytes, "bytes");
          assert.ok(
            initialTransferBytes < 1_000_000,
            "la carga inicial de tienda debe mantenerse por debajo de 1 MB",
          );
        }
        await page.waitForTimeout(800);
        if (width === 390 && theme === "dark") {
          await page.locator('.hero a[href="#catalogo"]').click();
          await page.locator(".half-trigger").first().click();
          assert.equal(await page.locator("#halfDialog").evaluate(node => node.open), true);
          await page.locator("#halfClose").click();
          await page.locator("#storeHeader .brand").click();
          await page.locator(".hero-logo").waitFor();
        }
        const socialImages = await page
          .locator('meta[property="og:image"], meta[name="twitter:image"]')
          .evaluateAll((tags) => tags.map((tag) => tag.content));
        assert.deepEqual(
          socialImages,
          [
            "https://barrio-ice.vercel.app/assets/brand/og-barrio-ice-social-v3.png",
            "https://barrio-ice.vercel.app/assets/brand/og-barrio-ice-social-v3.png",
          ],
          "las imágenes sociales deben usar una URL absoluta de producción",
        );
        const measurements = await page.evaluate(() => ({
          width: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          documentHeight: document.documentElement.scrollHeight,
          logoTop: document.querySelector(".hero-logo")?.getBoundingClientRect()
            .top,
          logoLeft: document
            .querySelector(".hero-logo")
            ?.getBoundingClientRect().left,
          copyRight: document
            .querySelector(".hero-copy")
            ?.getBoundingClientRect().right,
          headerLogo: (() => {
            const logo = document.querySelector(".brand img"),
              box = logo.getBoundingClientRect();
            return {
              height: box.height,
              ratio: box.width / box.height,
              naturalRatio: logo.naturalWidth / logo.naturalHeight,
              right: box.right,
            };
          })(),
          brandRight: document.querySelector(".brand")?.getBoundingClientRect()
            .right,
          actionsLeft: document
            .querySelector(".actions")
            ?.getBoundingClientRect().left,
          actionsRight: document
            .querySelector(".actions")
            ?.getBoundingClientRect().right,
          titleTop: document
            .querySelector(".hero .lede")
            ?.getBoundingClientRect().top,
          statusBottom: document
            .querySelector(".hero .eyebrow")
            ?.getBoundingClientRect().bottom,
          promoTop: document
            .getElementById("promoText")
            ?.getBoundingClientRect().top,
          theme: document.documentElement.dataset.theme,
          promo: document.getElementById("promoText")?.textContent,
          tickerStyle: [
            getComputedStyle(document.querySelector(".promo-ticker")).transform,
            getComputedStyle(document.querySelector(".promo-ticker-track")).transform,
            getComputedStyle(document.querySelector(".promo-ticker")).overflowX,
          ],
          shortButtons: [...document.querySelectorAll("button")]
            .filter((button) => {
              const box = button.getBoundingClientRect();
              return box.width > 0 && box.height > 0 && box.height < 44;
            })
            .map((button) => ({
              text: button.innerText,
              height: Math.round(button.getBoundingClientRect().height),
            }))
            .slice(0, 8),
          overflow: [...document.querySelectorAll("body *")]
            .map((node) => ({
              tag: node.tagName,
              id: node.id,
              cls: typeof node.className === "string" ? node.className : "",
              right: Math.round(node.getBoundingClientRect().right),
              left: Math.round(node.getBoundingClientRect().left),
            }))
            .filter((node) => node.right > innerWidth + 1 || node.left < -1)
            .slice(0, 8),
        }));
        assert.ok(
          measurements.scrollWidth <= measurements.width,
          `desbordamiento horizontal en ${width}x${height} (${theme}): ${measurements.scrollWidth}px; ${JSON.stringify(measurements)}`,
        );
        assert.equal(
          Math.round(measurements.headerLogo.height),
          width < 700 ? 40 : 52,
          `altura del logo del header incorrecta en ${width}px`,
        );
        assert.ok(
          Math.abs(
            measurements.headerLogo.ratio -
              measurements.headerLogo.naturalRatio,
          ) < 0.05,
          `el logo debe conservar su proporción en ${width}px`,
        );
        assert.ok(
          measurements.brandRight <= measurements.actionsLeft + 1,
          `la marca se cruza con los controles en ${width}px`,
        );
        assert.ok(
          measurements.actionsRight <= width,
          `los controles del header se desbordan en ${width}px`,
        );
        if (width < 901) {
          assert.ok(
            measurements.statusBottom < measurements.logoTop &&
              measurements.logoTop < measurements.titleTop,
            `en móvil, el logo original debe ir entre el estado y el texto: ${JSON.stringify(measurements)}`,
          );
        } else {
          assert.ok(
            measurements.logoLeft >= measurements.copyRight - 1,
            `en escritorio, el logo debe ocupar la columna derecha sin cruzar el texto (${width}px): ${JSON.stringify(measurements)}`,
          );
        }
        assert.ok(
          measurements.promoTop < measurements.documentHeight,
          `la promo debe seguir accesible al desplazarse en ${width}x${height}`,
        );
        assert.equal(measurements.theme, theme);
        assert.deepEqual(
          measurements.shortButtons,
          [],
          `todos los botones deben medir al menos 44 px (${width}x${height})`,
        );
        const titleFits = await page
          .locator(".hero h1")
          .evaluate((node) => {
            const style = getComputedStyle(node);
            const accessibleOnly = style.position === "absolute" && style.clip !== "auto";
            return node.textContent.trim() === "Barrio Ice" &&
              (accessibleOnly || node.scrollWidth <= node.clientWidth + 1);
          });
        assert.ok(
          titleFits,
          `el título accesible debe caber en ${width}x${height}`,
        );
        if (saveScreenshots) await page.screenshot({
          path: path.join(output, `tienda-${width}x${height}-${theme}.png`),
        });
        if (width === 390 && height === 844) {
          await page.evaluate(() => {
            if (document.getElementById("sheet").classList.contains("open"))
              window.__barrio.closeCart();
          });
          if (saveScreenshots)
            await page.screenshot({
              path: path.join(output, "tienda-movil-" + theme + ".jpg"),
              type: "jpeg",
              quality: 76,
            });
          await page.locator('.hero a[href="#catalogo"]').click();
          await page
            .getByRole("button", { name: /Pequeño/ })
            .first()
            .click();
          if (await page.locator("#promoDialog").isVisible()) {
            await page.locator("#promoGiftFlavor").selectOption("Limón");
            assert.equal(await page.locator("#biXBuilder .bi-x-cup-scene").count(), 2);
            assert.match(await page.locator("#biXBuilder").innerText(), /Limón/);
            await page.locator("#promoConfirm").click();
            const whatsappSample = await page.evaluate(() => {
              const message = window.__barrio.orderMessage({ id: "TEST123456", items: [{ n: "Granizado", tipo: "granizado", sabores: ["Mora"], secondFlavor: "Limón", s: "Pequeño", q: 1, p: 12000 }], cliente: { nombre: "Ana", celular: "3001234567" }, entrega: { tipo: "recoger" }, pago: "Nequi", total: 12000 });
              return { message, url: window.BarrioIceWhatsApp.buildWhatsAppUrl("3001234567", message) };
            });
            assert.match(whatsappSample.message, /2x1: Mora \+ Limón/);
            assert.match(whatsappSample.url, /%F0%9F%A7%8A/);
            assert.equal(new URL(whatsappSample.url).searchParams.get("text"), whatsappSample.message);
            if (saveScreenshots) {
              await page.locator("#biXBuilder").scrollIntoViewIfNeeded();
              await page.waitForTimeout(800);
              await page.locator("#biXBuilder").screenshot({ path: path.join(output, "armador-390.png") });
            }
            assert.equal(await page.evaluate(() => window.__barrio.cart[0]?.secondFlavor), "Limón");
            await page.evaluate(() => { window.__barrio.menu.theme = "navidad"; window.__barrio.render(); });
            assert.notEqual(await page.locator(".bi-x-builder-santa").first().evaluate((node) => getComputedStyle(node).display), "none");
            await page.evaluate(() => { window.__barrio.menu.theme = "normal"; window.__barrio.render(); });
          }
          console.log("Línea agregada desde la tienda, verificando carrito");
          const cartState = await page.evaluate(() => ({
            lines: window.__barrio?.cart?.length ?? "no cart",
            total: document.getElementById("fabTotal")?.textContent,
            toast: document.getElementById("toast")?.textContent,
            ready: window.__barrio?.store?.ready ?? "no store",
          }));
          assert.ok(
            cartState.lines > 0,
            "agregar desde una tarjeta debe actualizar el carrito: " +
              JSON.stringify(cartState),
          );
          await page.locator("#fab").click();
          await page
            .getByText("Subtotal", { exact: true })
            .waitFor({ timeout: 5000 });
          const openCartState = await page.evaluate(() => ({
            modal:
              document.getElementById("sheet").getAttribute("aria-hidden") ===
              "false",
            inertPage: document
              .getElementById("storefront")
              .hasAttribute("inert"),
            fixedBody: getComputedStyle(document.body).position === "fixed",
            focused: document.activeElement.id,
          }));
          assert.deepEqual(
            openCartState,
            { modal: true, inertPage: true, fixedBody: true, focused: "close" },
            "el carrito debe atrapar el foco y bloquear el fondo",
          );
          await page.keyboard.press("Escape");
          await page.waitForFunction(
            () => !document.getElementById("sheet").classList.contains("open"),
          );
          const closedCartState = await page.evaluate(() => ({
            modal:
              document.getElementById("sheet").getAttribute("aria-hidden") ===
              "true",
            inertPage: document
              .getElementById("storefront")
              .hasAttribute("inert"),
            fixedBody: getComputedStyle(document.body).position === "fixed",
            focused: document.activeElement.id,
          }));
          assert.deepEqual(
            closedCartState,
            { modal: true, inertPage: false, fixedBody: false, focused: "fab" },
            "al cerrar se debe restaurar scroll, fondo y foco",
          );
          await page.locator("#fab").click();
          const cartText = await page.locator("#summary").innerText();
          assert.match(cartText, /Ahorro por promo/);
          assert.match(cartText, /Se paga aparte/);
          assert.match(await page.locator("#lines").innerText(), /REGALO 2x1/);
          await page
            .locator("[data-gift-flavor]")
            .first()
            .selectOption("Limón");
          assert.match(
            await page.locator("#lines").innerText(),
            /Granizado de Limón/,
          );
          await page.locator("#cash").fill("10000");
          assert.equal(await page.locator("#cashChange").innerText(), "");
          await page.locator("#cash").fill("15000");
          assert.match(
            await page.locator("#cashChange").innerText(),
            /Cambio para devolver/,
          );
        }
        if ([360, 768, 1366, 1920].includes(width)) {
          await page.locator('.hero a[href="#catalogo"]').click();
          await page.locator('[data-flavor="Mora"][data-size="1"]').click();
          if (await page.locator("#promoDialog").isVisible()) {
            await page.locator("#promoGiftFlavor").selectOption("Limón");
            await page.locator("#promoConfirm").click();
          }
          await page.locator("#biXBuilder").scrollIntoViewIfNeeded();
          const builderFits = await page.locator("#biXBuilder").evaluate((host) => {
            const box = host.getBoundingClientRect();
            return [...host.querySelectorAll(".bi-x-cup-scene")].every((cup) => {
              const rect = cup.getBoundingClientRect();
              return rect.left >= box.left && rect.right <= box.right;
            }) && document.documentElement.scrollWidth <= document.documentElement.clientWidth;
          });
          assert.equal(builderFits, true, "El armador debe caber en " + width + "px");
          if (saveScreenshots && width === 1366) {
            await page.waitForTimeout(800);
            await page.locator("#biXBuilder").screenshot({ path: path.join(output, "armador-1366.png") });
          }
        }
        if (width === 1440 && height === 900) {
          await page.evaluate(() => {
            if (document.getElementById("sheet").classList.contains("open"))
              window.__barrio.closeCart();
          });
          if (saveScreenshots)
            await page.screenshot({
              path: path.join(output, "tienda-escritorio-" + theme + ".jpg"),
              type: "jpeg",
              quality: 76,
            });
        }
        if (width === 360 && height === 640) {
          const stress = await page.evaluate(() => {
            const day = String(new Date().getDay());
            const longName = "SaborSinEspacios" + "X".repeat(86);
            const names = Array.from({ length: 45 }, (_, index) =>
              index === 0
                ? longName
                : "Sabor de prueba " + String(index).padStart(2, "0"),
            );
            window.__barrio.menu.cat = names.map((name, index) => ({
              n: name,
              c: index % 2 ? "#5bc0eb" : "#9b3fd6",
              l: index === 0,
            }));
            window.__barrio.menu.dias[day] = names;
            window.__barrio.menu.agotados[day] = [names[1]];
            window.__barrio.menu.precios.semana = [999999999999, 999999999999, 999999999999];
            window.__barrio.menu.precios.jueves = [...window.__barrio.menu.precios.semana];
            window.__barrio.menu.precios.finde = [...window.__barrio.menu.precios.semana];
            window.__barrio.menu.bebidas = [
              {
                n: "Bebida de prueba con nombre muy largo",
                p: 999999999999,
                icon: "🥤",
              },
            ];
            window.__barrio.menu.combos = [
              {
                n: "Combo de prueba con nombre excesivamente largo",
                d: "Descripción larga para comprobar el ajuste de la tarjeta",
                p: 999999999999,
                items: [],
              },
            ];
            window.__barrio.render();
            const cards = [...document.querySelectorAll("#flavors .flavor")];
            return {
              count: cards.length,
              documentWidth: document.documentElement.scrollWidth,
              clientWidth: document.documentElement.clientWidth,
              overflowingCards: cards.filter(
                (node) => node.scrollWidth > node.clientWidth + 1,
              ).length,
              overflowingSizeButtons: [
                ...document.querySelectorAll(".size"),
              ].filter((node) => node.scrollWidth > node.clientWidth + 1)
                .length,
              longNameFits:
                cards[0]?.querySelector("h3")?.scrollWidth <=
                cards[0]?.querySelector("h3")?.clientWidth + 1,
              adultBadge: cards[0]?.querySelector(".tag.adult")?.textContent,
              soldDisabled: [
                ...(cards[1]?.querySelectorAll(".size") || []),
              ].every((node) => node.disabled),
            };
          });
          assert.equal(
            stress.count,
            45,
            "la tienda debe mostrar más de 40 productos",
          );
          assert.ok(
            stress.documentWidth <= stress.clientWidth,
            "los datos largos no deben crear scroll horizontal: " +
              JSON.stringify(stress),
          );
          assert.equal(
            stress.overflowingCards,
            0,
            "las tarjetas de productos no deben desbordarse: " +
              JSON.stringify(stress),
          );
          assert.equal(
            stress.overflowingSizeButtons,
            0,
            "los precios extensos deben caber en sus botones: " +
              JSON.stringify(stress),
          );
          assert.equal(
            stress.longNameFits,
            true,
            "los nombres sin espacios deben partirse dentro de la tarjeta",
          );
          assert.match(
            stress.adultBadge,
            /\+18/,
            "la tarjeta +18 debe conservar la etiqueta",
          );
          assert.equal(
            stress.soldDisabled,
            true,
            "un producto agotado debe mantener sus tamaños desactivados",
          );
          await page.evaluate(() => {
            window.__barrio.menu.dias[String(new Date().getDay())] = [];
            window.__barrio.menu.combos = [];
            window.__barrio.menu.bebidas = [];
            window.__barrio.render();
          });
          assert.match(
            await page.locator("#flavors").innerText(),
            /Hoy aún no hay sabores publicados/,
          );
          await page.evaluate(() => {
            document.getElementById("name").value = "L".repeat(60);
            window.__barrio.cart = Array.from({ length: 48 }, (_, index) => ({
              k: "edge:" + index,
              n: "Pedido " + index + " · producto con nombre largo",
              s: "Grande",
              p: 999999999999,
              q: 1,
              g: false,
              adulto: false,
              tipo: "bebida",
            }));
            window.__barrio.draw();
            window.__barrio.openCart();
          });
          const longOrder = await page.evaluate(() => ({
            lines: document.querySelectorAll("#lines .cart-line").length,
            sheetScrolls:
              document.querySelector(".sheet-scroll").scrollHeight >
              document.querySelector(".sheet-scroll").clientHeight,
            horizontalOverflow:
              document.documentElement.scrollWidth >
              document.documentElement.clientWidth,
            nameLength: document.getElementById("name").value.length,
          }));
          assert.equal(
            longOrder.lines,
            48,
            "un pedido largo debe conservar todas sus líneas",
          );
          assert.equal(
            longOrder.sheetScrolls,
            true,
            "el carrito largo debe poder desplazarse dentro de la hoja",
          );
          assert.equal(
            longOrder.horizontalOverflow,
            false,
            "el pedido largo no debe ampliar la pantalla",
          );
          assert.equal(
            longOrder.nameLength,
            60,
            "el nombre largo debe respetar el límite del campo",
          );
          await page.evaluate(() => window.__barrio.closeCart());
        }
        await page.close();
      }
    }
    for (const theme of ["dark"]) {
      for (const [label, viewport] of process.env.VISUAL_QUICK === "1"
        ? [
            ["movil", { width: 390, height: 844 }],
            ["escritorio", { width: 1440, height: 900 }],
          ]
        : [
            ["compacto", { width: 360, height: 640 }],
            ["movil", { width: 390, height: 844 }],
            ["tablet", { width: 768, height: 1024 }],
            ["escritorio", { width: 1440, height: 900 }],
          ]) {
        console.log("Panel", theme, label);
        const context = await browser.newContext({
          viewport,
          deviceScaleFactor: 1,
          serviceWorkers: "block",
        });
        const page = await context.newPage();
        await interceptFirebase(page);
        page.on("pageerror", (error) => errors.push(error.stack || error.message));
        await page.addInitScript(freezeDate);
        if (theme === "dark" && label === "movil")
          await page.addInitScript(() => {
            Object.defineProperty(navigator, "userAgent", {
              configurable: true,
              value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1",
            });
          });
        await page.addInitScript(
          ({ menu, orders, themeValue }) => {
            if (!localStorage.getItem("barrio-ice-visual-menu"))
              localStorage.setItem("barrio-ice-visual-menu", JSON.stringify(menu));
            if (!localStorage.getItem("barrio-ice-visual-orders"))
              localStorage.setItem(
                "barrio-ice-visual-orders",
                JSON.stringify(
                  orders.map((order, index) =>
                    Object.assign({}, order, {
                      creadoEn: index === 0 ? "2026-10-07T23:54:00Z" : "2026-10-07T21:00:00Z",
                    }),
                  ),
                ),
              );
            localStorage.setItem("barrio-ice-theme", JSON.stringify(themeValue));
          },
          { menu: sampleMenu, orders: sampleOrders, themeValue: theme },
        );
        await page.goto(address + "/admin/?e2e=1&intro=0", { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => !!window.__barrioAdminE2E);
        const openAdmin = async () => {
          await page.evaluate(() =>
            window.__barrioAdminE2E.startSession({
              uid: "NDdEIdTQiqMS947ENRr7aEq1i6B3",
              email: "dueno@example.com",
            }),
          );
          await page
            .getByRole("heading", { name: "Estado de la tienda" })
            .waitFor();
        };
        await openAdmin();
        // La sesión limpia la memoria; simular la primera instantánea remota.
        await page.evaluate(() => window.__barrioAdminE2E.replaceOrders(
          JSON.parse(localStorage.getItem("barrio-ice-visual-orders") || "[]"),
        ));
        if (theme === "dark" && label === "movil") {
          assert.equal(await page.locator("#installBar").isVisible(), true);
          await page.locator("#installNow").click();
          assert.match(await page.locator("#installHelp").innerText(), /Añadir a pantalla de inicio/);
        }
        if (saveScreenshots && label === "movil")
          await page.screenshot({
            path: path.join(output, "admin-" + label + "-" + theme + ".jpg"),
            type: "jpeg",
            quality: 76,
          });
        assert.equal(
          await page.locator("#loginError").innerText(),
          "",
          "el login no debe mostrar texto auxiliar ni error en estado normal",
        );
        assert.equal(
          (await page.locator(".admin-top h1").innerText()).trim(),
          "Panel del barrio",
        );
        assert.deepEqual(
          await page.locator(".admin-nav [role=tab]").evaluateAll((buttons) =>
            buttons.map((button) => {
              const label = button.cloneNode(true);
              label.querySelector(".badge")?.remove();
              return label.textContent.replace(/\s+/g, " ").trim();
            }),
          ),
          ["Hoy", "Pedidos", "Cocina", "Menú", "Mostrador", "Ventas", "Contabilidad", "Ajustes"],
          "las pestañas del panel deben estar en el HTML y en el orden acordado",
        );
        if (theme === "dark" && label === "movil") {
          await page.locator('[data-admin-tab="stats"]').click();
          const firstBar = page.locator(".chart-grid .bar-row").first();
          await firstBar.waitFor();
          const bounds = await firstBar.evaluate((node) => {
            const rect = node.getBoundingClientRect();
            return { left: rect.left, right: rect.right, width: rect.width, viewport: innerWidth };
          });
          assert.ok(bounds.width > 0 && bounds.left >= 0 && bounds.right <= bounds.viewport);
          await page.locator('[data-admin-tab="pos"]').click();
          assert.equal(await page.locator(".pos-checkout").evaluate((node) => getComputedStyle(node).position), "static");
          await page.locator('[data-pos-flavor="Mora"]').click();
          await page.locator("#posPromoGift").selectOption("Limón");
          await page.locator('[data-pos-size="Mediano"]').click();
          assert.match(await page.locator(".pos-cart").innerText(), /2x1: Mora \+ Limón/);
          await page.locator("[data-pos-clear]").click();
          const accountant = await context.newPage();
          accountant.on("pageerror", (error) => errors.push(error.stack || error.message));
          await interceptFirebase(accountant);
          await accountant.clock.setFixedTime(new Date("2026-10-07T17:00:00Z"));
          await accountant.goto(address + "/admin/?e2e=1&intro=0", { waitUntil: "domcontentloaded" });
          await accountant.waitForFunction(() => !!window.__barrioAdminE2E);
          const table = accountant.locator(".accounting table");
          await accountant.evaluate(() => {
            const orders = JSON.parse(localStorage.getItem("barrio-ice-visual-orders"));
            const draft = { id: "PRUEBA-VENTA-FASE7", fecha: "2026-10-07", creadoEn: "2026-10-07T17:00:00Z", fechaPago: "2026-10-07", pagadoEn: "2026-10-07T17:30:00Z",
              estado: "Pagado", canal: "recoger", pago: "Nequi", total: 18000, subtotal: 18000, domicilio: 0, descuento: 0,
              entrega: { tipo: "recoger" }, cliente: { nombre: "Prueba" }, items: [{ n: "Gaseosa", tipo: "bebida", p: 9000, q: 2 }] };
            window.__barrioAdminE2E.startSession({ uid: "NDdEIdTQiqMS947ENRr7aEq1i6B3", email: "dueño@example.test" });
            window.__barrioAdminE2E.replaceOrders([draft, ...orders]);
          });
          await accountant.locator('[data-admin-tab="stats"]').click();
          await accountant.locator("#statsPayment").selectOption("Nequi");
          await accountant.locator(".chart-grid").getByText("Gaseosa", { exact: true }).waitFor();
          await accountant.waitForFunction(() => /18[.\s]000/.test(document.querySelector(".metrics")?.innerText || ""));
          await accountant.locator('[data-admin-tab="accounting"]').click();
          await table.getByRole("cell", { name: "Nequi", exact: true }).waitFor();
          await accountant.getByLabel("Contado en Nequi", { exact: true }).fill("17000");
          for (const input of await accountant.locator('input[name^="count-"]').all()) if (!await input.inputValue()) await input.fill("0");
          await accountant.getByLabel("Notas", { exact: true }).fill("Diferencia de prueba");
          await accountant.getByRole("button", { name: "Guardar cierre" }).click();
          await accountant.getByText(/Cierre guardado por/).waitFor();
          assert.match(await table.getByRole("row").filter({ hasText: "Nequi" }).innerText(), /−\$\s?1[.\s]?000/);
          await accountant.getByRole("button", { name: "Gastos y compras", exact: true }).click();
          await accountant.getByLabel("Proveedor").fill("Proveedor de prueba");
          await accountant.getByLabel("Valor en COP").fill("4200");
          await accountant.getByLabel("Foto del comprobante (opcional)").setInputFiles(path.join(root, "assets/brand/icon-192.png"));
          await accountant.getByRole("button", { name: "Registrar", exact: true }).click();
          await accountant.getByText("Proveedor de prueba", { exact: true }).waitFor();
          await accountant.getByRole("button", { name: "Ver foto" }).click();
          await accountant.locator("#accountReceipt[open] img").evaluate((image) => image.decode());
          await accountant.getByRole("button", { name: "Cerrar comprobante" }).click();
          await accountant.getByRole("button", { name: "Costos y margen", exact: true }).click();
          const sku = accountant.getByLabel("Producto y presentación");
          const drink = await sku.locator("option").evaluateAll((values) => values.find((option) => option.textContent === "Gaseosa")?.value);
          assert.ok(drink);
          await sku.selectOption(drink);
          await accountant.getByLabel("Costo unitario en COP").fill("2000");
          await accountant.getByRole("button", { name: "Guardar costo" }).click();
          await accountant.getByText("Costo guardado.", { exact: true }).waitFor();
          await accountant.getByRole("button", { name: "Inventario", exact: true }).click();
          await sku.selectOption(drink);
          await accountant.getByLabel("Unidades contadas").fill("3");
          await accountant.getByLabel("Avisar cuando queden").fill("1");
          await accountant.getByRole("button", { name: "Guardar conteo" }).click();
          await accountant.getByText("Conteo guardado.", { exact: true }).waitFor();
          await accountant.waitForFunction(() => document.querySelector('form[data-stock] button[type="submit"]')?.disabled === false);
          await page.evaluate((sku) => {
            const key = "barrio-ice-visual-orders", orders = JSON.parse(localStorage.getItem(key));
            const sale = orders.find((order) => order.id === "PRUEBA-VENTA-FASE7");
            const counts = JSON.parse(localStorage.getItem("barrio-ice-visual-inventario"));
            const countedAt = Date.parse(counts.find((row) => row.id === sku).actualizadoEn);
            localStorage.setItem(key, JSON.stringify(orders.map((row) => row === sale ? { ...row, pagadoEn: new Date(countedAt - 60000).toISOString() } : row)
              .concat({ ...sale, id: "INVENTARIO-FASE7", pagadoEn: new Date(countedAt + 60000).toISOString() })));
          }, drink);
          await accountant.getByText("Stock bajo", { exact: true }).waitFor();
          assert.equal(await table.getByRole("row").filter({ hasText: "Gaseosa" }).getByRole("cell").nth(1).innerText(), "1");
          await accountant.getByRole("button", { name: "Exportar", exact: true }).click();
          const workbook = accountant.waitForEvent("download");
          await accountant.getByRole("button", { name: "Descargar Excel" }).click();
          const downloaded = await workbook;
          const contents = fs.readFileSync(await downloaded.path());
          assert.equal(contents.subarray(0, 2).toString(), "PK");
          for (const label of ["Ventas", "Gastos y compras", "Cierres", "Proveedor de prueba", "PRUEBA-VENTA-FASE7"]) assert.ok(contents.includes(Buffer.from(label)));
          await accountant.getByRole("button", { name: "Auditoría", exact: true }).click();
          await table.getByRole("cell", { name: "Costo", exact: true }).waitFor();
          await accountant.evaluate(() => window.__barrioAdminE2E.startSession({ uid: "empleado-fase-7", email: "turno@example.test" }));
          assert.equal(await accountant.locator('[data-admin-tab="accounting"]').isVisible(), false);
          await accountant.locator('[data-admin-tab="accounting"]').evaluate((node) => node.click());
          assert.equal(await accountant.locator(".accounting").count(), 0);
          await accountant.close();
          await page.evaluate(() => {
            const orders = JSON.parse(localStorage.getItem("barrio-ice-visual-orders"));
            window.__barrioAdminE2E.replaceOrders(orders.filter((row) => !["PRUEBA-VENTA-FASE7", "INVENTARIO-FASE7"].includes(row.id)));
          });
        }
        await page.locator('[data-admin-tab="menu"]').click();
        await page.getByRole("heading", { name: "Catálogo de sabores" }).waitFor();
        if (theme === "dark" && label === "movil") {
          const originalMenu = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          const originalOrders = await page.evaluate(() => localStorage.getItem("barrio-ice-visual-orders"));
          await page.locator('[data-category-color="bebidas"]').fill("#168856");
          await page.locator('[data-product-color="combos"]').first().fill("#7722cc");
          await page.locator("#saveProductColors").click();
          await page.waitForFunction(() => document.getElementById("productColorsSaved")?.textContent.includes("Guardado"));
          const colorMenu = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          assert.equal(colorMenu.categoryColors.bebidas, "#168856");
          assert.equal(colorMenu.bebidas[0].color, undefined);
          assert.equal(colorMenu.combos[0].color, "#7722cc");
          assert.deepEqual(colorMenu.precios, originalMenu.precios);
          for (const [key, value] of Object.entries(originalMenu.promos)) assert.equal(colorMenu.promos[key], value);
          assert.equal(await page.locator(".bi-x-pricing-day").count(), 7);
          assert.equal(originalMenu.dailyPricing, undefined, "Abrir el editor no debe migrar los datos");
          const normal = page.locator('[data-bi-price="miercoles"][data-list="normal"][data-index="0"]');
          assert.equal(await normal.inputValue(), "12.000");
          await normal.fill("12345");
          await page.locator('[data-bi-price="miercoles"][data-list="promoPrices"][data-index="0"]').fill("16000");
          assert.match(await page.locator(".bi-x-pricing-dirty").innerText(), /sin guardar/);
          await page.locator('[data-bi-day="miercoles"] .bi-x-pricing-copy > summary').click();
          await page.locator('[data-bi-copy-target="miercoles"][value="jueves"]').check();
          await page.locator('[data-bi-copy="miercoles"]').click();
          assert.equal(await page.locator('[data-bi-price="jueves"][data-list="promoPrices"][data-index="0"]').inputValue(), "16.000");
          await page.locator("#savePrices").click();
          await page.waitForFunction(() => document.getElementById("priceSaved")?.textContent.includes("Precios guardados"));
          const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          assert.equal(Object.keys(saved.dailyPricing).length, 7);
          assert.equal(saved.dailyPricing.miercoles.normal[0], 12345);
          assert.equal(saved.dailyPricing.jueves.promoPrices[0], 16000);
          assert.deepEqual(saved.precios, originalMenu.precios);
          for (const [key, value] of Object.entries(originalMenu.promos)) assert.equal(saved.promos[key], value);
          if (saveScreenshots) await page.locator("#biXDailyPricing").screenshot({ path: path.join(output, "precios-por-dia-390.png") });
          assert.equal(await page.evaluate(() => localStorage.getItem("barrio-ice-visual-orders")), originalOrders);
          await page.locator('[data-admin-tab="pos"]').click();
          await page.locator('[data-pos-flavor="Mora"]').click();
          await page.locator('[data-pos-size="Pequeño"]').click();
          assert.match(await page.locator(".pos-totals").innerText(), /16\.000/);
          await page.locator("#posPromo").uncheck();
          assert.match(await page.locator(".pos-totals").innerText(), /12\.345/);
          assert.equal(await page.locator(".pos-gift").count(), 0);
          await page.locator("[data-pos-clear]").click();
          await page.goto(address + "/?e2e=1&intro=0#carta", { waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => !!window.__barrio?.store?.ready);
          await page.locator('[data-flavor="Mora"][data-size="0"]').click();
          await page.locator("#promoConfirm").click();
          assert.match(await page.locator("#fabTotal").innerText(), /16\.000/);
          await page.evaluate(() => { window.__barrio.menu.dailyPricing.miercoles.promoPrices[0] = 17000; window.__barrio.render(); });
          assert.match(await page.locator("#fabTotal").innerText(), /17\.000/);
          assert.match(await page.locator("#toast").innerText(), /Actualizamos/);
          await page.evaluate(() => { window.__barrio.menu.funcionesNuevas.preciosPorDia = false; window.__barrio.render(); });
          assert.match(await page.locator("#fabTotal").innerText(), /12\.000/);
          await page.evaluate((value) => localStorage.setItem("barrio-ice-visual-menu", JSON.stringify(value)), originalMenu);
          await page.goto(address + "/admin/?e2e=1&intro=0", { waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => !!window.__barrioAdminE2E);
          await openAdmin();
          await page.evaluate((value) => window.__barrioAdminE2E.replaceOrders(JSON.parse(value)), originalOrders);
        }
        await page.locator('[data-admin-tab="orders"]').click();
        const renderedOrders = await page.locator("#adminView").innerText();
        assert.match(renderedOrders, /REGALO 2x1/, "el panel debe mostrar pedidos y regalos");
        if (theme === "dark" && label === "movil") {
          const popupPromise = page.waitForEvent("popup");
          await page.locator("[data-print]").first().click();
          const printPopup = await popupPromise;
          await printPopup.locator(".ticket").waitFor();
          assert.match(await printPopup.locator(".brand").innerText(), /BARRIO ICE/);
          assert.ok(await printPopup.locator(".item").count() > 0);
          await printPopup.close();
          await page.locator('[data-admin-tab="settings"]').click();
          const diagnostics = page.locator("#diagnosticsCard");
          await diagnostics.waitFor();
          assert.equal(await diagnostics.locator('[data-diagnostic="menu-document"]').getAttribute("class"), "diagnostic-ok");
          assert.equal(await diagnostics.locator('[data-diagnostic="whatsapp"]').getAttribute("class"), "diagnostic-ok");
          assert.equal(await diagnostics.locator('[data-diagnostic="hours"]').getAttribute("class"), "diagnostic-ok");
          assert.ok(await diagnostics.locator("[data-diagnostic]").count() >= 9);
          const ownerConfig = await page.evaluate(() => localStorage.getItem("barrio-ice-visual-menu"));
          const ownerOrders = await page.evaluate(() => localStorage.getItem("barrio-ice-visual-orders"));
          await page.locator("#editBrandPhrases").click();
          const phraseEditor = page.locator("#brandPhraseEditor");
          const phraseFilter = phraseEditor.getByLabel("Dónde aparecen");
          await phraseFilter.selectOption("hero");
          const heroRows = phraseEditor.locator(".phrase-editor-row:visible");
          assert.equal(await heroRows.count(), 3);
          await heroRows.first().getByLabel("Frase", { exact: true }).fill("Montería, frase de prueba.");
          await heroRows.nth(1).getByLabel("Activa", { exact: true }).uncheck();
          await phraseEditor.getByRole("button", { name: "Añadir frase" }).click();
          await heroRows.last().getByLabel("Frase", { exact: true }).fill("Otro frío para la prueba.");
          await phraseEditor.getByRole("button", { name: "Guardar frases" }).click();
          await phraseEditor.getByText("Frases guardadas.", { exact: true }).waitFor();
          const phraseConfig = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          assert.equal(phraseConfig.brandPhrases.filter((phrase) => phrase.place === "hero" && phrase.active).length, 3);
          assert.deepEqual(phraseConfig.precios, JSON.parse(ownerConfig).precios);
          const phrasePage = await context.newPage();
          phrasePage.on("pageerror", (error) => errors.push(error.stack || error.message));
          await interceptFirebase(phrasePage);
          await phrasePage.clock.install({ time: new Date("2026-10-07T17:00:00Z") });
          await phrasePage.goto(address + "/?e2e=1&intro=0#inicio", { waitUntil: "domcontentloaded" });
          const heroPhrase = phrasePage.locator('[data-brand-phrase="hero"]');
          const tickerPhrase = phrasePage.locator('.promo-ticker-track > span:first-child [data-brand-phrase="ticker"]');
          await heroPhrase.getByText("Montería, frase de prueba.", { exact: true }).waitFor();
          const previousTicker = await tickerPhrase.textContent();
          const interval = await phrasePage.evaluate(() => window.BarrioBrandPhrases.ROTATION_MS);
          await phrasePage.clock.fastForward(interval + 100);
          assert.match(await heroPhrase.innerText(), /fresco de la cuadra/);
          assert.notEqual(await tickerPhrase.textContent(), previousTicker);
          await phrasePage.locator("#toggleBrandPhrases").click();
          const stoppedPhrase = await heroPhrase.innerText();
          await phrasePage.clock.fastForward(interval + 100);
          assert.equal(await heroPhrase.innerText(), stoppedPhrase);
          assert.equal(await phrasePage.locator(".promo-ticker-track").evaluate((node) => getComputedStyle(node).animationName), "none");
          await phrasePage.locator("#toggleBrandPhrases").click();
          await phrasePage.clock.fastForward(interval + 100);
          assert.equal(await heroPhrase.innerText(), "Otro frío para la prueba.");
          await phrasePage.emulateMedia({ reducedMotion: "reduce" });
          await phrasePage.locator("#toggleBrandPhrases").waitFor({ state: "hidden" });
          await phrasePage.clock.fastForward(interval + 100);
          assert.equal(await heroPhrase.innerText(), "Otro frío para la prueba.");
          await phrasePage.evaluate(() => { location.hash = "#carta"; });
          await phrasePage.locator("#catalogSearch").fill("no coincide con ningún producto de prueba");
          await phrasePage.locator("#catalogEmptyPhrase").waitFor();
          await phrasePage.close();
          await phraseEditor.getByRole("button", { name: "Cerrar editor de frases" }).click();
          await page.evaluate((value) => localStorage.setItem("barrio-ice-visual-menu", value), ownerConfig);
          await page.reload({ waitUntil: "domcontentloaded" });
          await openAdmin();
          await page.locator('[data-admin-tab="settings"]').click();
          await page.locator("#editCampaigns").click();
          const campaignEditor = page.locator("#campaignEditor");
          const campaignForm = campaignEditor.locator("#campaignForm");
          const saveCampaign = campaignEditor.locator("#saveCampaign");
          await campaignEditor.getByRole("button", { name: "Crear evento o promo" }).click();
          assert.equal(await campaignForm.locator('option[value="rifa"]').evaluate((option) => option.disabled), true);
          await campaignForm.getByLabel("Título").fill("Evento de prueba");
          await campaignForm.getByLabel("Descripción").fill("Una publicación con imagen y fechas de prueba.");
          await campaignForm.getByLabel("Imagen (enlace HTTPS)").fill("https://example.test/evento.webp");
          await campaignForm.getByLabel("Fecha de fin").fill("2026-10-06");
          await saveCampaign.click();
          assert.match(await campaignForm.getByLabel("Fecha de fin").evaluate((node) => node.validationMessage), /posterior/);
          await campaignForm.getByLabel("Fecha de fin").fill("2026-10-07");
          await campaignForm.getByLabel("Texto del botón").fill("Consultar la carta");
          await campaignForm.getByLabel("Enlace del botón").fill("#carta");
          await campaignForm.getByLabel("Activo", { exact: true }).check();
          await saveCampaign.click();
          const eventRow = campaignEditor.getByRole("button", { name: /Evento de prueba/ });
          assert.match(await eventRow.innerText(), /Publicado/);
          await campaignEditor.getByRole("button", { name: "Crear evento o promo" }).click();
          await campaignForm.getByLabel("Título").fill("Promo de mañana");
          await campaignForm.getByLabel("Tipo").selectOption("promo");
          await campaignForm.getByLabel("Descripción").fill("Una promoción programada para la prueba.");
          await campaignForm.getByLabel("Fecha de inicio").fill("2026-10-08");
          await campaignForm.getByLabel("Fecha de fin").fill("2026-10-08");
          await campaignForm.getByLabel("Activo", { exact: true }).check();
          await saveCampaign.click();
          const promoRow = campaignEditor.getByRole("button", { name: /Promo de mañana/ });
          assert.match(await promoRow.innerText(), /Programado/);

          const eventsPage = await context.newPage();
          eventsPage.on("pageerror", (error) => errors.push(error.stack || error.message));
          await interceptFirebase(eventsPage);
          await eventsPage.addInitScript(freezeDate);
          await eventsPage.route("https://example.test/evento.webp", (route) => route.fulfill({
            contentType: "image/webp", path: path.join(root, "assets/brand/logo-dark.webp"),
          }));
          await eventsPage.goto(address + "/?e2e=1&intro=0#inicio", { waitUntil: "domcontentloaded" });
          const featured = eventsPage.locator("#featuredCampaigns");
          await featured.getByRole("heading", { name: "Evento de prueba" }).waitFor();
          assert.equal(await featured.getByRole("heading", { name: "Promo de mañana" }).count(), 0);
          assert.equal(await eventsPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          await eventsPage.setViewportSize({ width: 1440, height: 900 });
          const details = eventsPage.locator("#campaignDetails");
          const openDetails = featured.getByRole("button", { name: "Ver detalles de Evento de prueba" });
          await openDetails.click();
          assert.equal(await details.isVisible(), true);
          await details.locator("img").evaluate((image) => image.decode());
          assert.equal(await details.getByRole("link", { name: "Consultar la carta" }).getAttribute("href"), "#carta");
          await eventsPage.keyboard.press("Escape");
          assert.equal(await openDetails.evaluate((button) => button === document.activeElement), true);
          await featured.getByRole("link", { name: "Ver todos" }).click();
          await eventsPage.locator("#eventos").getByRole("heading", { name: "Evento de prueba" }).waitFor();
          await eventsPage.locator("#eventos").getByRole("link", { name: "Consultar la carta" }).click();
          await eventsPage.waitForURL((url) => url.hash === "#carta");

          await promoRow.click();
          await campaignForm.getByLabel("Fecha de inicio").fill("2026-10-07");
          await campaignForm.getByLabel("Título").fill("Promo temporal de prueba");
          await saveCampaign.click();
          const publishedPromo = campaignEditor.getByRole("button", { name: /Promo temporal de prueba/ });
          assert.match(await publishedPromo.innerText(), /Publicado/);
          await eventsPage.evaluate(() => { location.hash = "#inicio"; });
          await featured.getByRole("heading", { name: "Promo temporal de prueba" }).waitFor();
          await eventRow.click();
          await campaignForm.getByLabel("Activo", { exact: true }).uncheck();
          await saveCampaign.click();
          await featured.getByRole("heading", { name: "Evento de prueba" }).waitFor({ state: "detached" });
          await publishedPromo.click();
          page.once("dialog", (dialog) => dialog.accept());
          await campaignEditor.getByRole("button", { name: "Eliminar" }).click();
          await featured.waitFor({ state: "hidden" });
          const campaignConfig = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          assert.deepEqual(campaignConfig.campaigns.map(({ title, active }) => [title, active]), [["Evento de prueba", false]]);
          assert.deepEqual(campaignConfig.precios, JSON.parse(ownerConfig).precios);
          assert.deepEqual(campaignConfig.promos, JSON.parse(ownerConfig).promos);
          await eventsPage.close();
          await campaignEditor.getByRole("button", { name: "Cerrar editor de eventos" }).click();
          await page.evaluate((value) => localStorage.setItem("barrio-ice-visual-menu", value), ownerConfig);
          await page.reload({ waitUntil: "domcontentloaded" });
          await openAdmin();
          await page.locator('[data-admin-tab="settings"]').click();
          await page.locator("#editOrderSettings").click();
          await page.locator("#newTable").click();
          await page.locator('#tableRows input[name="label"]').fill("7");
          await page.locator("#tableSubmit").click();
          await page.getByText("Mesas guardadas.", { exact: true }).waitFor();
          const savedTable = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-tables")).tables[0]);
          assert.equal(savedTable.label, "7");
          assert.match(savedTable.token, /^[0-9a-f]{32}$/);
          for (const extension of ["png", "pdf"]) {
            const pending = page.waitForEvent("download");
            await page.locator('[data-table-action="' + extension + '"]').click();
            const download = await pending;
            assert.ok(download.suggestedFilename().endsWith("." + extension));
            const file = path.join(output, "mesa-qr." + extension);
            await download.saveAs(file);
            assert.equal(fs.readFileSync(file).subarray(1, 4).toString(), extension.toUpperCase());
          }
          await page.locator("#deliveryPricingEnabled").check();
          await page.locator("#deliveryFeeBase").fill("5000");
          await page.locator("#addDeliveryZone").click();
          await page.locator('[name="zoneName"]').fill("Centro");
          await page.locator('[name="zoneFee"]').fill("2500");
          await page.locator('#deliverySettings button[type="submit"]').click();
          await page.getByText("Tarifas de domicilio guardadas.", { exact: true }).waitFor();
          const fees = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")).deliveryPricing);
          assert.equal(fees.base, 5000);
          assert.deepEqual(fees.zoneFees, { centro: 2500 });
          await page.locator("#closeOrderSettings").click();
          await page.evaluate((value) => localStorage.setItem("barrio-ice-visual-menu", value), ownerConfig);
          await page.evaluate(() => {
            const id = "MESA-PRUEBA";
            const order = { id, estado: "Nuevo", mesa: { label: "7", kind: "mesa" }, nombre: "Prueba", pago: "Caja", total: 12000,
              items: [{ n: "Granizado de prueba", q: 1, s: "Pequeño" }] };
            const kitchenKey = "barrio-ice-visual-kitchen";
            localStorage.setItem(kitchenKey, JSON.stringify([order]));
            const orderKey = "barrio-ice-visual-orders";
            const saved = JSON.parse(localStorage.getItem(orderKey) || "[]");
            localStorage.setItem(orderKey, JSON.stringify([{ ...order, canal: "local_qr", entrega: { tipo: "local_qr" }, cliente: { nombre: "Prueba" } }, ...saved]));
            for (const key of [kitchenKey, orderKey]) window.dispatchEvent(new StorageEvent("storage", { key }));
          });
          await page.locator('[data-admin-tab="kitchen"]').click();
          await page.locator('[data-order-id="MESA-PRUEBA"] [data-kitchen-state="Preparando"]').click();
          await page.locator('[data-order-id="MESA-PRUEBA"] [data-kitchen-state="Listo"]').waitFor();
          assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-tracking"))["MESA-PRUEBA"].estado), "Preparando");
          await page.evaluate((value) => {
            window.__barrioAdminE2E.replaceOrders(JSON.parse(value));
            localStorage.removeItem("barrio-ice-visual-kitchen");
            window.dispatchEvent(new StorageEvent("storage", { key: "barrio-ice-visual-kitchen" }));
            const key = "barrio-ice-visual-tracking";
            const saved = JSON.parse(localStorage.getItem(key) || "{}");
            delete saved["MESA-PRUEBA"];
            localStorage.setItem(key, JSON.stringify(saved));
          }, ownerOrders);
          await page.locator('[data-admin-tab="settings"]').click();
          await page.locator("#editSitePages").click();
          const editor = page.locator("#sitePagesDialog");
          await editor.waitFor();
          const editorActions = await editor.evaluate((dialog) => {
            const rect = dialog.getBoundingClientRect();
            const button = dialog.querySelector("#saveSitePages").getBoundingClientRect();
            return { fits: rect.top >= 0 && rect.bottom <= innerHeight + 1 && rect.right <= innerWidth + 1,
              buttonVisible: button.top >= 0 && button.bottom <= innerHeight + 1 };
          });
          assert.deepEqual(editorActions, { fits: true, buttonVisible: true });
          await editor.getByLabel("Nombre para Sedes").fill("Visítanos");
          await editor.getByRole("button", { name: "Subir Sedes" }).click();
          await editor.locator('[data-tab="eventos"] [data-site-active]').uncheck();
          await editor.getByRole("button", { name: "Añadir sede" }).click();
          const venue = editor.locator(".site-location-row").last();
          await venue.getByLabel("Nombre").fill("Sede de prueba");
          await venue.getByLabel("Dirección").fill("Dirección de prueba");
          await venue.getByLabel("Horarios").fill("Martes a domingo");
          await venue.getByLabel("Teléfono", { exact: true }).fill("601 234 5678");
          await venue.getByLabel("WhatsApp").fill("300 000 0000");
          await venue.getByLabel("Enlace del mapa").fill("https://maps.google.com/?q=ubicacion%20de%20prueba");
          await venue.getByLabel("Enlace de la foto").fill(address.replace(/^http:/, "https:") + "/assets/brand/logo-dark.webp");
          await venue.getByLabel("Publicar sede").check();
          await editor.getByRole("button", { name: "Guardar y publicar" }).click();
          await page.getByText("Cambios publicados.", { exact: true }).waitFor();
          const withPublishedPages = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          assert.deepEqual(withPublishedPages.siteNavigation.map((tab) => tab.id), ["home", "sedes", "carta", "eventos"]);
          assert.equal(withPublishedPages.siteNavigation[3].active, false);
          assert.equal(withPublishedPages.locations.at(-1).whatsapp, "573000000000");
          assert.deepEqual(withPublishedPages.precios, JSON.parse(ownerConfig).precios);
          const storePage = await context.newPage();
          storePage.on("pageerror", error => errors.push(error.stack || error.message));
          await storePage.route("https://127.0.0.1:**/assets/brand/logo-dark.webp", (route) => route.fulfill({
            contentType: "image/webp", path: path.join(root, "assets/brand/logo-dark.webp"),
          }));
          await interceptFirebase(storePage);
          await storePage.goto(address + "/?e2e=1&intro=0#sedes", { waitUntil: "domcontentloaded" });
          await storePage.locator("#locationsTitle").waitFor();
          assert.equal(await storePage.locator("#locationsTitle").textContent(), "Visítanos");
          assert.equal(await storePage.getByRole("heading", { name: "Sede de prueba" }).count(), 1);
          const venueCard = storePage.locator(".store-location").filter({ hasText: "Sede de prueba" });
          assert.equal(await venueCard.getByRole("link", { name: /Ver en el mapa/ }).getAttribute("target"), "_blank");
          assert.equal(await venueCard.getByRole("link", { name: /Llamar/ }).getAttribute("href"), "tel:6012345678");
          assert.equal(await venueCard.getByRole("link", { name: /WhatsApp/ }).getAttribute("href"), "https://wa.me/573000000000");
          await venueCard.locator("img").scrollIntoViewIfNeeded();
          await storePage.waitForFunction(() => !!document.querySelector("#storeLocations img")?.naturalWidth);
          assert.equal(await storePage.locator('#storeNav [href="#eventos"]').count(), 0);
          await storePage.evaluate(() => { location.hash = "#eventos"; });
          await storePage.waitForURL((url) => url.hash === "#inicio");
          assert.equal(new URL(storePage.url()).hash, "#inicio");
          assert.equal(await storePage.locator("#eventos").isVisible(), false);
          await storePage.close();
          await editor.getByRole("button", { name: "Cerrar editor" }).click();
          await page.evaluate((value) => localStorage.setItem("barrio-ice-visual-menu", value), ownerConfig);
          await page.locator('[data-admin-tab="menu"]').click();
          await page.locator("#editCatalogV3").click();
          const catalogEditor = page.locator("#catalogEditor");
          assert.equal(await catalogEditor.getByRole("button", { name: "Descargar respaldo" }).count(), 0);
          await catalogEditor.getByRole("button", { name: "Categorías", exact: true }).click();
          await catalogEditor.getByRole("button", { name: "Nueva categoría" }).click();
          const editorEntry = page.locator("#catalogEntryEditor");
          await editorEntry.getByLabel("Nombre").fill("Selección de prueba");
          await editorEntry.getByLabel("Ícono o emoji").fill("🧊");
          await editorEntry.getByLabel("Color", { exact: true }).fill("#7722cc");
          await editorEntry.getByRole("button", { name: "Aplicar a la carta" }).click();
          await catalogEditor.getByRole("button", { name: "Productos", exact: true }).click();
          await catalogEditor.getByRole("button", { name: "Nuevo producto" }).click();
          await editorEntry.getByLabel("Nombre").fill("Producto de prueba");
          await editorEntry.locator('select[name="category"]').selectOption({ label: "Selección de prueba" });
          const galleryField = editorEntry.getByLabel("Elegir foto de la galería");
          await galleryField.setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
          await editorEntry.getByText("No pudimos leer la foto.", { exact: false }).waitFor();
          await galleryField.setInputFiles(path.join(root, "assets/brand/icon-192.png"));
          await editorEntry.getByRole("img", { name: "Vista previa de la foto" }).waitFor();
          await editorEntry.getByLabel("Visible en la carta").check();
          await editorEntry.getByLabel("Solo mayores de 18").check();
          await editorEntry.getByLabel("Popular", { exact: true }).check();
          await editorEntry.getByLabel("Presentación", { exact: true }).first().fill("Media");
          await editorEntry.getByLabel("Precio fijo en COP").first().fill("31000");
          await editorEntry.getByRole("button", { name: "Añadir presentación" }).click();
          await editorEntry.getByLabel("Presentación", { exact: true }).last().fill("Botella");
          await editorEntry.getByLabel("Precio fijo en COP").last().fill("57000");
          await editorEntry.getByRole("button", { name: "Aplicar a la carta" }).click();
          const row = catalogEditor.locator("[data-product-id]").filter({ hasText: "Producto de prueba" });
          await row.locator('input[name="picked"]').check();
          await catalogEditor.locator('select[name="bulkPresentation"]').selectOption("Botella");
          await catalogEditor.getByLabel("Nuevo precio en COP").fill("58000");
          await catalogEditor.getByRole("button", { name: "Cambiar precios" }).click();
          await catalogEditor.getByRole("button", { name: "Duplicar", exact: true }).click();
          let downloadedBackup = false;
          const detectDownload = () => { downloadedBackup = true; };
          page.on("download", detectDownload);
          await catalogEditor.getByRole("button", { name: "Guardar carta" }).click();
          await catalogEditor.getByText("Carta publicada.", { exact: true }).waitFor();
          const published = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          const photoUrl = published.bebidas.find((entry) => entry.n === "Producto de prueba").image;
          assert.match(photoUrl, /^\/api\/catalog-photo\?id=[0-9a-f]{64}$/);
          const photo = await page.evaluate((id) => localStorage.getItem("barrio-ice-visual-photo-" + id), photoUrl.split("=")[1]);
          const [photoHeader, photoBytes] = photo.split(",", 2);
          assert.equal(published.bebidas.find((entry) => entry.n === "Producto de prueba").presentations[1].price, 58000);
          assert.equal(published.bebidas.find((entry) => entry.n === "Producto de prueba · copia").active, false);
          assert.deepEqual(published.precios, JSON.parse(ownerConfig).precios);
          const customer = await context.newPage();
          await interceptFirebase(customer);
          await customer.route("**" + photoUrl, (route) => route.fulfill({
            contentType: photoHeader.startsWith("data:image/webp") ? "image/webp" : "image/jpeg",
            body: Buffer.from(photoBytes, "base64"),
          }));
          customer.on("pageerror", (error) => errors.push(error.stack || error.message));
          await customer.goto(address + "/?e2e=1&intro=0#carta", { waitUntil: "domcontentloaded" });
          const chip = customer.getByRole("button", { name: /Selección de prueba/ });
          await chip.click();
          const product = customer.locator("[data-catalog-card]").filter({ hasText: "Producto de prueba" });
          assert.equal(await product.count(), 1);
          assert.match(await product.innerText(), /Popular/);
          const productPhoto = product.locator(".catalog-product-photo");
          await productPhoto.scrollIntoViewIfNeeded();
          await customer.waitForFunction((url) => [...document.images].some((image) => image.getAttribute("src") === url && image.naturalWidth > 0), photoUrl);
          assert.ok(await productPhoto.evaluate((image) => {
            const frame = image.getBoundingClientRect();
            const name = image.parentElement.querySelector("h3").getBoundingClientRect();
            return getComputedStyle(image).objectFit === "contain" && frame.height >= 190 && frame.bottom <= name.top;
          }), "La foto debe mostrarse grande, completa y encima del nombre");
          await product.getByRole("button", { name: "Aumentar cantidad" }).click();
          await product.getByRole("button", { name: /Botella/ }).click();
          assert.equal(await product.locator(".selection-badge b").innerText(), "2");
          await customer.locator("#cartTop").click();
          await customer.locator("#ageBox").waitFor();
          assert.match(await customer.locator("#lines").innerText(), /Botella/);
          assert.match(await customer.locator("#lines").innerText(), /58\.000/);
          await customer.close();
          await row.getByRole("button", { name: "Editar Producto de prueba", exact: true }).click();
          assert.equal(await editorEntry.locator("#catalogPhotoPreview").getAttribute("src"), photoUrl);
          await editorEntry.getByRole("button", { name: "Quitar foto" }).click();
          await editorEntry.locator("#catalogPhotoPreview").waitFor({ state: "hidden" });
          await editorEntry.getByRole("button", { name: "Aplicar a la carta" }).click();
          await catalogEditor.getByRole("button", { name: "Guardar carta" }).click();
          await catalogEditor.getByText("Carta publicada.", { exact: true }).waitFor();
          assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")).bebidas
            .find((item) => item.n === "Producto de prueba").image), "");
          page.off("download", detectDownload);
          assert.equal(downloadedBackup, false, "Guardar la carta no debe descargar un respaldo");
          await catalogEditor.getByRole("button", { name: "Cerrar editor" }).click();
          await page.evaluate((value) => localStorage.setItem("barrio-ice-visual-menu", value), ownerConfig);
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => !!window.__barrioAdminE2E);
          await openAdmin();
          await page.evaluate((value) => window.__barrioAdminE2E.replaceOrders(JSON.parse(value)), ownerOrders);
          await page.locator('[data-admin-tab="settings"]').click();
          await page.locator("#themeSetting").selectOption("navidad");
          await page.locator('[data-feature="armador"]').uncheck();
          await page.locator("#promoSetting").fill("Mensaje de prueba");
          await page.locator("#saveFeatureSettings").click();
          await page.waitForFunction(() => document.getElementById("featureSettingsSaved")?.textContent.includes("Guardado correctamente"));
          const savedSettings = await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")));
          assert.equal(savedSettings.theme, "navidad");
          assert.equal(savedSettings.funcionesNuevas.armador, false);
          assert.equal(savedSettings.promoBanner, "Mensaje de prueba");
          await page.locator("#themeSetting").selectOption("normal");
          await page.locator('[data-feature="armador"]').check();
          await page.locator("#promoSetting").fill("");
          await page.locator("#saveSettingsV4").click();
          await page.waitForFunction(() => document.getElementById("settingsSaved")?.textContent.includes("Guardado correctamente"));
          await page.waitForFunction(
            () => !!document.getElementById("diagnosticsVersion")?.textContent,
          );
          await page.locator("#repairTrackingV4").click();
          await page.getByText("2 seguimientos reparados.", { exact: true }).waitFor();
          const repairedTracking = await page.evaluate(() =>
            JSON.parse(localStorage.getItem("barrio-ice-visual-tracking") || "{}"),
          );
          assert.equal(Object.keys(repairedTracking).length, 2);
          assert.deepEqual(
            Object.keys(repairedTracking.PEDIDO1).sort(),
            ["creadoEn", "estado", "fecha", "nombreCorto", "tipo"],
            "la reparación solo debe publicar datos mínimos",
          );
          await page.locator('[data-admin-tab="orders"]').click();
          await page.locator('[data-status="PEDIDO1"]').selectOption("Preparando");
          await page.waitForFunction(() => {
            const tracking = JSON.parse(localStorage.getItem("barrio-ice-visual-tracking") || "{}");
            return tracking.PEDIDO1?.estado === "Preparando";
          });
          const updatedTracking = await page.evaluate(() =>
            JSON.parse(localStorage.getItem("barrio-ice-visual-tracking") || "{}").PEDIDO1,
          );
          assert.equal(updatedTracking.estado, "Preparando");
          assert.ok(updatedTracking.actualizadoEn);
          assert.equal("celular" in updatedTracking, false);
          await page.evaluate(() => {
            const audited = JSON.parse(localStorage.getItem("barrio-ice-visual-orders") || "[]");
            audited[0].total = 1;
            audited[0].notas = "x".repeat(251);
            audited[0].entrega.direccion = "https://example.com";
            audited[1].cliente.celular = audited[0].cliente.celular;
            audited[1].creadoEn = "2026-10-07T23:55:00Z";
            window.__barrioAdminE2E.replaceOrders(audited);
          });
          const auditWarning = page.locator('[data-order-id="PEDIDO1"] [data-audit-warning]');
          await auditWarning.waitFor();
          assert.match(await auditWarning.innerText(), /Total no cuadra/);
          assert.match(await auditWarning.innerText(), /Posible duplicado/);
          assert.match(await auditWarning.innerText(), /Texto sospechoso/);
          await page.locator('[data-order-select="PEDIDO1"]').check();
          assert.equal(await page.locator("#deleteSelected").isEnabled(), true);
          const bulkDeleteDialog = page.waitForEvent("dialog");
          const bulkDeleteClick = page
            .locator("#deleteSelected")
            .click({ noWaitAfter: true });
          await (await bulkDeleteDialog).accept();
          await bulkDeleteClick;
          await page.locator('[data-order-id="PEDIDO1"]').waitFor({ state: "detached" });
          const deletedOrder = page.evaluate(() =>
            JSON.parse(localStorage.getItem("barrio-ice-visual-orders") || "[]").some(
              (order) => order.id === "PEDIDO1",
            ),
          );
          assert.equal(await deletedOrder, false);
          const singleDeleteDialog = page.waitForEvent("dialog");
          const singleDeleteClick = page
            .locator('[data-delete-order="PEDIDO2"]')
            .click({ noWaitAfter: true });
          await (await singleDeleteDialog).accept();
          await singleDeleteClick;
          await page.locator('[data-order-id="PEDIDO2"]').waitFor({ state: "detached" });
          const flavorName = "Tequila de prueba";
          await page.locator('[data-admin-tab="menu"]').click();
          await page.locator("#newFlavorName").fill(flavorName);
          await page.locator("#newFlavorAdult").check();
          await page.locator("#newFlavorCupStyle").selectOption("black");
          await page.locator("#addFlavorV4").click();
          await page.locator("#saveCatalogV4").click();
          await page.getByText("Guardado correctamente.", { exact: true }).last().waitFor();
          const persistedAdult = await page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("barrio-ice-visual-menu") || "{}").cat?.find(
                (item) => item.n === "Tequila de prueba",
              )?.l,
          );
          assert.equal(persistedAdult, true, "+18 debe persistir al guardar el menú");
          assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("barrio-ice-visual-menu")).cat.find((item) => item.n === "Tequila de prueba").cupStyle), "black");
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => !!window.__barrioAdminE2E);
          await openAdmin();
          await page.locator('[data-admin-tab="menu"]').click();
          const ageState = () =>
            page.locator("[data-cat-name]").evaluateAll((inputs) => {
              const name = inputs.find((input) => input.value === "Tequila de prueba");
              return (
                name?.closest(".editable-row")?.querySelector("[data-cat-adult]")
                  ?.checked ?? null
              );
            });
          assert.equal(await ageState(), true, "+18 debe seguir marcado tras guardar y recargar");
          await page.locator('[data-v4-flavor="Tequila de prueba"]').click();
          await page.locator("#saveDayMenu").click();
          await page.getByText("Guardado correctamente.", { exact: true }).last().waitFor();
          const availability = await page.evaluate(
            () => JSON.parse(localStorage.getItem("barrio-ice-visual-menu") || "{}").dias?.["3"],
          );
          assert.ok(availability?.includes(flavorName), "el sabor debe publicarse para el miércoles");
          await page.goto(address + "/?e2e=1&intro=0#carta", { waitUntil: "domcontentloaded" });
          await page.waitForFunction(() => !!window.__barrio?.store?.ready);
          const flavorCard = page.locator(".flavor").filter({ hasText: flavorName });
          await flavorCard.waitFor();
          assert.match(await flavorCard.locator(".tag.adult").innerText(), /\+18/);
          await flavorCard.locator(`[data-flavor="${flavorName}"]`).first().click();
          assert.ok(await page.locator("#biXBuilder .bi-x-cup-black").count() > 0);
          if (await page.locator("#promoDialog").isVisible()) await page.locator("#promoConfirm").click();
          await page.locator("#fab").click();
          assert.equal(await page.locator("#ageBox").isVisible(), true);
          await page.locator("#name").fill("Cliente Prueba");
          await page.locator("#phone").fill("3001234567");
          await page.locator("#delivery").selectOption("recoger");
          await page.locator("#cash").fill("15000");
          await page.locator("#send").click();
          assert.match(await page.locator("#checkoutError").innerText(), /Confirma que eres mayor de 18 años/);
          await page.locator("#age").check();
          assert.equal(await page.locator("#age").isChecked(), true, "la confirmación debe quedar marcada");
          await page.evaluate(() => { window.open = () => null; });
          await page.locator("#send").click();
          await page.waitForFunction(
            () => new URLSearchParams(location.search).has("pedido"),
            { timeout: 5000 },
          ).catch(async () => {
            const failureState = await page.evaluate(() => ({
              url: location.href,
              error: document.getElementById("checkoutError")?.textContent,
              age: document.getElementById("age")?.checked,
              adult: window.__barrio.cart.some((line) => line.adulto),
              writes: JSON.parse(localStorage.getItem("barrio-ice-visual-writes") || "[]").length,
            }));
            throw new Error(
              "pedido adulto no se guardó: " +
                JSON.stringify({ failureState, pageErrors: errors }),
            );
          });
          const orderWrites = await page.evaluate(() =>
            JSON.parse(localStorage.getItem("barrio-ice-visual-writes") || "[]"),
          );
          const orderWrite = orderWrites.find((write) => write.path.startsWith("pedidos/"));
          const trackingWrite = orderWrites.find((write) => write.path.startsWith("seguimiento/"));
          assert.ok(orderWrite, "el pedido adulto debe guardarse en Firestore");
          assert.ok(trackingWrite, "el seguimiento debe crearse en el mismo lote");
          assert.equal(orderWrite.data.mayor18, true);
          assert.equal(orderWrite.data.tieneLicor, true);
          assert.deepEqual(
            Object.keys(trackingWrite.data).sort(),
            ["creadoEn", "estado", "fecha", "nombreCorto", "tipo"],
            "el documento público de seguimiento no debe incluir datos personales",
          );
          await page.waitForFunction(
            () => Boolean(document.querySelector("#steps .step.active")),
          );
          const trackingText = await page.locator("#trackingCopy, #trackingMeta").allTextContents();
          assert.match(
            trackingText.join(" "),
            /Cliente/,
            "seguimiento: " + JSON.stringify(await page.evaluate(() => ({
              href: location.href,
              copy: document.getElementById("trackingCopy")?.textContent,
              meta: document.getElementById("trackingMeta")?.textContent,
              writes: localStorage.getItem("barrio-ice-visual-writes"),
            }))),
          );
          assert.doesNotMatch(trackingText.join(" "), /3001234567|Prueba/);
          assert.match(await page.locator("#trackingPhrase").innerText(), /barrio|fresquito/);
          assert.deepEqual(
            await page.locator("#steps .step span").allTextContents(),
            ["Nuevo", "Preparando", "Listo", "Entregado", "Pagado"],
            "el cliente debe poder ver cada estado del pedido",
          );
        }
        if (label === "escritorio") {
          await page.locator('[data-admin-tab="settings"]').click();
          const bottomControl = page.locator("#repairTrackingV4");
          await bottomControl.waitFor();
          await page.evaluate(async () => {
            document.documentElement.style.scrollBehavior = "auto";
            document
              .getElementById("repairTrackingV4")
              .scrollIntoView({ block: "end" });
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          });
          const bottomBar = await page.evaluate(() => {
            const last = document
              .getElementById("repairTrackingV4")
              ?.getBoundingClientRect();
            const nav = document.querySelector(".admin-nav")?.getBoundingClientRect();
            return {
              actionBottom: last?.bottom ?? null,
              actionTop: last?.top ?? null,
              viewportHeight: innerHeight,
              navTop: nav?.top ?? null,
              navBottom: nav?.bottom ?? null,
              hiddenByNav: !!last && !!nav && last.top < nav.bottom,
            };
          });
          console.log("Panel al final del scroll:", JSON.stringify(bottomBar));
          assert.ok(
            bottomBar.actionBottom <= bottomBar.viewportHeight,
            "la última acción del panel debe quedar dentro del viewport al final",
          );
          assert.equal(
            bottomBar.hiddenByNav,
            false,
            "la navegación no debe tapar la última acción del panel",
          );
          if (saveScreenshots)
            await page.screenshot({
              path: path.join(output, "admin-escritorio-" + theme + ".jpg"),
              type: "jpeg",
              quality: 76,
            });
        }
        await context.close();
      }
    }
    assert.deepEqual(
      errors,
      [],
      "la página no debe generar errores de JavaScript",
    );
    console.log(
      `Comprobación visual headless: ${dimensions.length} tamaños × tema oscuro; panel autenticado${saveScreenshots ? "; capturas guardadas en tests/screenshots" : ""}.`,
    );
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
