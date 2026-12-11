const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require("node:path").join(__dirname, "../delivery-location.js"), "utf8");
function setup({ secure = true, supported = true } = {}) {
  const nodes = {};
  for (const id of ["useLocation", "locationStatus", "locationActions", "locationMap", "delivery", "removeLocation"]) {
    nodes[id] = { value: id === "delivery" ? "domicilio" : "", classList: { toggle() {} },
      addEventListener(type, fn) { this[type] = fn; }, removeAttribute(key) { delete this[key]; } };
  }
  const pending = [];
  const events = {};
  const context = {
    document: { getElementById: id => nodes[id], addEventListener: (name, fn) => { events[name] = fn; } },
    navigator: supported ? { geolocation: { getCurrentPosition: (ok, fail) => pending.push({ ok, fail }) } } : {},
    window: { isSecureContext: secure, addEventListener: (name, fn) => { events[name] = fn; } },
  };
  for (const key of ["localStorage", "sessionStorage"]) Object.defineProperty(context, key, { get() { throw Error("Location must not use storage"); } });
  vm.runInNewContext(source, context);
  return { nodes, pending, events, api: context.window.BarrioDeliveryLocation };
}
const position = { coords: { latitude: 8.75, longitude: -75.88, accuracy: 20 } };
const app = setup();
assert.equal(app.pending.length, 0, "Permission must wait for a click");
app.nodes.useLocation.click();
app.nodes.useLocation.click();
assert.equal(app.pending.length, 1, "Do not request twice while busy");
app.pending[0].ok(position);
assert.equal(app.api.mapUrl(), "https://www.google.com/maps?q=8.75,-75.88");
assert.equal(app.nodes.locationActions.hidden, false);
app.nodes.removeLocation.click();
assert.equal(app.api.mapUrl(), "");
assert.equal(app.nodes.locationActions.hidden, true);
for (const code of [1, 2, 3]) {
  app.nodes.useLocation.click();
  app.pending.at(-1).fail({ code });
  assert.match(app.nodes.locationStatus.textContent, /dirección/);
  assert.equal(app.nodes.useLocation.disabled, false);
  assert.equal(app.api.mapUrl(), "");
}
app.nodes.useLocation.click();
const stale = app.pending.at(-1);
app.nodes.delivery.value = "recoger";
app.nodes.delivery.change();
stale.ok(position);
assert.equal(app.api.mapUrl(), "", "Ignore a late result after switching delivery");
app.nodes.delivery.value = "domicilio";
app.nodes.useLocation.click();
app.pending.at(-1).ok({ coords: { latitude: 1000, longitude: 0 } });
assert.equal(app.api.mapUrl(), "", "Reject invalid coordinates");
app.nodes.useLocation.click();
app.pending.at(-1).ok(position);
app.events["barrio:repeat-order"]();
assert.equal(app.api.mapUrl(), "", "Repeating an order must not reuse GPS");
app.nodes.useLocation.click();
app.pending.at(-1).ok({ coords: { latitude: 0.0000001, longitude: -0.0000001 } });
assert.equal(app.api.mapUrl(), "https://www.google.com/maps?q=0.0000001,-0.0000001", "Maps links use decimal notation");
for (const options of [{ secure: false }, { supported: false }]) {
  const unavailable = setup(options);
  unavailable.nodes.useLocation.click();
  assert.match(unavailable.nodes.locationStatus.textContent, /dirección/);
  assert.equal(unavailable.pending.length, 0);
}
console.log("Delivery location OK: gesture, success, errors, reset, stale callbacks and no storage.");
