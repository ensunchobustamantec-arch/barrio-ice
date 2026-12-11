(() => {
  "use strict";

  const { normalizeNavigation, normalizeLocations, legacyLocation, httpsUrl, phoneNumber, whatsappNumber, limits } = window.BarrioSitePages;
  const { clean, esc } = window.BarrioShared;
  const $ = (id) => document.getElementById(id);
  const dialog = $("sitePagesDialog");
  const form = $("sitePagesForm");
  const nav = $("siteNavigationRows");
  const locations = $("siteLocationRows");
  const status = $("sitePagesStatus");
  const submit = $("saveSitePages");
  let initial, save, createId, saving = false;

  function navRow(tab, name) {
    const item = document.createElement("li");
    item.className = "site-editor-row site-nav-row";
    item.dataset.tab = tab.id;
    item.innerHTML = `<label class="field"><span>Nombre para ${esc(name)}</span>
      <input data-site-label maxlength="${limits.label}" value="${esc(tab.label)}" required></label>
      <label class="check"><input type="checkbox" data-site-active ${tab.active ? "checked" : ""}> Publicar</label>
      <div class="site-order-actions">
        <button class="secondary" data-move="-1" type="button" aria-label="Subir ${esc(name)}">↑</button>
        <button class="secondary" data-move="1" type="button" aria-label="Bajar ${esc(name)}">↓</button>
      </div>`;
    return item;
  }

  const locationFields = [
    { key: "name", label: "Nombre", required: true, max: limits.name },
    { key: "address", label: "Dirección", max: limits.address },
    { key: "hours", label: "Horarios", placeholder: "Ej. lunes a sábado, de 11:00 a 20:00", max: limits.hours },
    { key: "phone", label: "Teléfono", type: "tel", max: limits.phone },
    { key: "whatsapp", label: "WhatsApp", type: "tel", max: limits.phone },
    { key: "maps", label: "Enlace del mapa", type: "url", placeholder: "https://…", max: limits.url },
    { key: "photo", label: "Enlace de la foto", type: "url", placeholder: "https://…", max: limits.url },
  ];

  function locationRow(entry = {}) {
    const row = document.createElement("fieldset");
    row.className = "site-editor-row site-location-row";
    row.dataset.locationId = entry.id || createId();
    row.innerHTML = `<legend>Sede</legend><div class="site-location-fields">
      ${locationFields.map(({ key, label, type, max, placeholder, required }) => `
        <label class="field"><span>${label}</span>
          <input name="${key}" type="${type || "text"}" maxlength="${max}" value="${esc(entry[key] || "")}"
            ${placeholder ? 'placeholder="' + placeholder + '"' : ""} ${required ? "required" : ""}>
        </label>`).join("")}
      </div>
      <div class="site-location-actions">
        <label class="check"><input name="active" type="checkbox" ${entry.active ? "checked" : ""}> Publicar sede</label>
        <button class="secondary" data-remove-location type="button">Quitar sede</button>
      </div>`;
    return row;
  }

  function syncRows() {
    const rows = Array.from(nav.children);
    rows.forEach((row, index) => {
      row.querySelector('[data-move="-1"]').disabled = index === 0;
      row.querySelector('[data-move="1"]').disabled = index === rows.length - 1;
    });
    Array.from(locations.children).forEach((row, index) => {
      row.querySelector("legend").textContent = "Sede " + (index + 1);
    });
    $("siteLocationsEmpty").hidden = locations.childElementCount > 0;
  }

  function read() {
    return {
      siteNavigation: Array.from(nav.children, (row) => ({
        id: row.dataset.tab,
        label: row.querySelector("[data-site-label]").value,
        active: row.querySelector("[data-site-active]").checked,
      })),
      locations: Array.from(locations.children, (row) => ({
        id: row.dataset.locationId,
        ...Object.fromEntries(Array.from(row.querySelectorAll("input"), (input) => [
          input.name, input.type === "checkbox" ? input.checked : input.value.trim(),
        ])),
      })),
    };
  }

  function normalized(value) {
    return {
      siteNavigation: normalizeNavigation(value.siteNavigation).map(({ id, label, active }) => ({ id, label, active })),
      locations: normalizeLocations(value.locations),
    };
  }

  function validate() {
    const selectors = [
      ['[data-site-label], [name="name"]', (text) => clean(text, limits.name), "Escribe un nombre."],
      ['[name="phone"]', phoneNumber, "Escribe un teléfono válido."],
      ['[name="whatsapp"]', whatsappNumber, "Escribe un número válido con código de país o un celular colombiano."],
      ['[type="url"]', httpsUrl, "Escribe un enlace que empiece por https://."],
    ];
    for (const [selector, validator, message] of selectors) {
      for (const input of form.querySelectorAll(selector)) {
        const value = input.value.trim();
        const valid = !value && !input.required || Boolean(validator(value));
        input.setCustomValidity(valid ? "" : message);
        if (!valid) return input.reportValidity();
      }
    }
    return true;
  }

  nav.addEventListener("click", (event) => {
    const button = event.target.closest("[data-move]");
    if (!button || saving) return;
    const row = button.closest("li");
    const up = button.dataset.move === "-1";
    const adjacent = up ? row.previousElementSibling : row.nextElementSibling;
    if (!adjacent) return;
    if (up) nav.insertBefore(row, adjacent);
    else nav.insertBefore(adjacent, row);
    syncRows();
    (button.disabled ? row.querySelector("[data-move]:enabled") : button).focus();
    const position = Array.from(nav.children).indexOf(row) + 1;
    status.textContent = row.querySelector("[data-site-label]").value + ", posición " + position + ".";
  });

  $("addSiteLocation").addEventListener("click", () => {
    if (saving) return;
    const row = locationRow();
    locations.append(row);
    syncRows();
    row.querySelector("input").focus();
  });
  locations.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-location]");
    if (!button || saving) return;
    const row = button.closest("fieldset");
    const next = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    syncRows();
    (next?.querySelector("[data-remove-location]") || $("addSiteLocation")).focus();
  });
  form.addEventListener("input", (event) => { event.target.setCustomValidity?.(""); });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving || !validate()) return;
    const data = normalized(read());
    const edited = Object.fromEntries(Object.entries(data).filter(([key, value]) =>
      JSON.stringify(value) !== JSON.stringify(initial[key])));
    if (!Object.keys(edited).length) {
      status.textContent = "No hay cambios para guardar.";
      return;
    }
    saving = submit.disabled = true;
    const body = form.querySelector(".site-editor-body");
    body.inert = true;
    status.textContent = "Guardando…";
    try {
      await save(edited);
      initial = data;
      status.textContent = "Cambios publicados.";
    } catch {
      status.textContent = "No se pudieron guardar los cambios. Revisa la conexión y vuelve a intentar.";
    } finally {
      body.inert = false;
      saving = submit.disabled = false;
    }
  });
  $("closeSiteEditor").addEventListener("click", () => dialog.close());

  window.BarrioSiteEditor = Object.freeze({
    open(menu, onSave, newId) {
      if (dialog.open || saving) return;
      createId = newId;
      const defaults = normalizeNavigation();
      const tabs = normalizeNavigation(menu.siteNavigation);
      const legacy = legacyLocation(menu);
      const entries = Array.isArray(menu.locations) ? normalizeLocations(menu.locations) : legacy ? [legacy] : [];
      nav.replaceChildren(...tabs.map((tab) => navRow(tab, defaults.find((item) => item.id === tab.id).label)));
      locations.replaceChildren(...entries.map(locationRow));
      syncRows();
      initial = normalized(read());
      save = onSave;
      status.textContent = "";
      dialog.showModal();
    },
    close() { dialog.close(); },
  });
})();
