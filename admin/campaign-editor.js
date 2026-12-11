(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const model = window.BarrioCampaigns, daily = window.BarrioDailyPricing;
  const dialog = $("campaignEditor"), form = $("campaignForm"), list = $("campaignList");
  const saveButton = $("saveCampaign"), removeButton = $("removeCampaign"), closeButton = $("closeCampaignEditor");
  const backButton = $("backCampaignList"), addButton = $("addCampaign"), feedback = $("campaignEditorStatus");
  const statusText = {
    raffle: "Rifa desactivada", inactive: "Inactivo", scheduled: "Programado",
    expired: "Vencido", "promo-disabled": "En espera del 2x1", published: "Publicado",
  };
  const fields = form.elements;
  const checkedFields = ["active", "featured", "requiresPromo"];
  for (const field of ["title", "description", "ctaLabel", "image", "ctaHref"]) {
    fields[field].maxLength = model.LIMITS[field] || model.LIMITS.url;
  }
  let campaigns, editing, revision, save, createId, readMenu, opener, busy = false;

  function flash(message) { feedback.textContent = message; }

  function listView(focus) {
    editing = null;
    form.hidden = saveButton.hidden = removeButton.hidden = backButton.hidden = true;
    $("campaignListView").hidden = false;
    const date = daily.dateKey(), promo = daily.getDayPromo(date, readMenu()) === "2x1";
    list.replaceChildren(...campaigns.map((entry) => {
      const row = document.createElement("li"), button = document.createElement("button");
      const main = document.createElement("span"), title = document.createElement("strong"), dates = document.createElement("small");
      const state = model.status(entry, date, promo), badge = document.createElement("small");
      button.type = "button";
      button.className = "campaign-editor-item";
      button.dataset.campaignId = entry.id;
      title.textContent = entry.title;
      dates.textContent = model.TYPES[entry.type] + " · " + entry.startsOn + " → " + entry.endsOn;
      badge.className = "campaign-status";
      badge.dataset.status = state;
      badge.textContent = statusText[state];
      main.append(title, dates);
      button.append(main, badge);
      row.append(button);
      return row;
    }));
    $("campaignListEmpty").hidden = campaigns.length > 0;
    addButton.disabled = campaigns.length >= model.MAX_ENTRIES;
    if (focus) {
      const next = [...list.querySelectorAll("button")].find((button) => button.dataset.campaignId === focus);
      (next || (addButton.disabled ? closeButton : addButton)).focus();
    }
  }

  function updateType() {
    const draft = fields.type.value === "rifa";
    $("campaignPublish").hidden = draft;
    $("campaignRaffleHelp").hidden = !draft;
    saveButton.disabled = draft;
    checkedFields.forEach((name) => { fields[name].disabled = draft; });
  }

  function edit(entry) {
    editing = entry || null;
    form.reset();
    const seed = entry || { type: "evento", startsOn: daily.dateKey(), featured: true };
    for (const input of form.querySelectorAll("[name]")) {
      input.setCustomValidity("");
      if (input.type === "checkbox") input.checked = seed[input.name] === true;
      else input.value = seed[input.name] || "";
    }
    updateType();
    $("campaignListView").hidden = true;
    form.hidden = saveButton.hidden = backButton.hidden = false;
    removeButton.hidden = !entry;
    $("campaignFormTitle").textContent = entry ? "Editar evento o promo" : "Nuevo evento o promo";
    flash("");
    fields.title.focus();
  }

  function validate(input, valid, message) {
    input.setCustomValidity(valid ? "" : message);
    return valid || input.reportValidity();
  }

  function draft() {
    const data = Object.fromEntries(new FormData(form));
    const image = data.image.trim(), ctaHref = data.ctaHref.trim(), ctaLabel = data.ctaLabel.trim();
    if (!validate(fields.title, data.title.trim(), "Escribe un título.")) return null;
    if (!validate(fields.description, data.description.trim(), "Escribe una descripción.")) return null;
    if (!validate(fields.endsOn, model.dateValid(data.startsOn) && model.dateValid(data.endsOn) && data.endsOn >= data.startsOn,
      "Elige una fecha de fin igual o posterior al inicio.")) return null;
    if (!validate(fields.image, !image || model.httpsUrl(image), "Usa un enlace HTTPS directo a la imagen.")) return null;
    if (!validate(fields.ctaHref, !ctaHref ? !ctaLabel : model.actionUrl(ctaHref), "Elige una sección o escribe un enlace HTTPS.")) return null;
    if (!validate(fields.ctaLabel, !ctaHref || ctaLabel, "Escribe el texto del botón.")) return null;
    const entry = { ...data, id: editing?.id || createId() };
    checkedFields.forEach((name) => { entry[name] = !fields[name].disabled && fields[name].checked; });
    return model.normalize(entry);
  }

  function lock(value) {
    busy = value;
    closeButton.disabled = saveButton.disabled = removeButton.disabled = backButton.disabled = value;
    form.inert = value;
  }

  async function persist(next, message, focus) {
    const previousFocus = document.activeElement;
    lock(true);
    flash("Guardando…");
    try {
      revision = await save(next, revision);
      campaigns = next;
    } catch (error) {
      flash(error.code === "campaign-conflict" ? "Otra sesión guardó cambios. Cierra y vuelve a abrir el editor para actualizar." : "No se pudo guardar. Revisa la conexión e inténtalo de nuevo.");
      lock(false);
      previousFocus?.focus({ preventScroll: true });
      return;
    }
    lock(false);
    listView(focus);
    flash(message);
  }

  addButton.onclick = () => edit();
  list.onclick = (event) => {
    const id = event.target.closest("[data-campaign-id]")?.dataset.campaignId;
    if (id) edit(campaigns.find((entry) => entry.id === id));
  };
  backButton.onclick = () => { const id = editing?.id || "new"; flash(""); listView(id); };
  closeButton.onclick = () => dialog.close();
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    if (!dialog.open) (document.getElementById(opener?.id) || opener)?.focus({ preventScroll: true });
  });
  fields.type.onchange = updateType;
  form.addEventListener("input", (event) => {
    event.target.setCustomValidity?.("");
    if (event.target === fields.startsOn) fields.endsOn.setCustomValidity("");
    if (event.target === fields.ctaLabel || event.target === fields.ctaHref) {
      fields.ctaLabel.setCustomValidity("");
      fields.ctaHref.setCustomValidity("");
    }
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    if (busy || fields.type.value === "rifa" || (!editing && campaigns.length >= model.MAX_ENTRIES)) return;
    const entry = draft();
    if (!entry) return;
    const next = editing ? campaigns.map((item) => item.id === entry.id ? entry : item) : [entry, ...campaigns];
    persist(next, "Cambios guardados.", entry.id);
  };
  removeButton.onclick = () => {
    if (!busy && editing && confirm("¿Eliminar «" + editing.title + "»?")) {
      persist(campaigns.filter((entry) => entry.id !== editing.id), "Evento o promo eliminado.", "new");
    }
  };

  window.BarrioCampaignEditor = Object.freeze({
    open(getMenu, onSave, newId) {
      if (dialog.open || busy) return;
      opener = document.activeElement;
      readMenu = getMenu;
      save = onSave;
      createId = newId;
      const menu = readMenu();
      campaigns = Array.isArray(menu.campaigns) ? menu.campaigns.map(model.normalize).filter(Boolean) : [];
      revision = menu.campaignRevision || "";
      flash("");
      listView();
      dialog.showModal();
    },
    close() { dialog.close(); },
  });
})();
