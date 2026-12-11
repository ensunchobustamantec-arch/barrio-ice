(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const model = window.BarrioBrandPhrases;
  const dialog = $("brandPhraseEditor"), form = $("brandPhraseForm"), rows = $("brandPhraseRows");
  const filter = $("brandPhraseFilter"), add = $("addBrandPhrase"), close = $("closeBrandPhraseEditor");
  const status = $("brandPhraseStatus"), submit = $("saveBrandPhrases"), template = $("brandPhraseRow");
  const body = form.querySelector(".site-editor-body");
  let revision, save, newId, openerId, busy = false;

  function options() {
    return Object.entries(model.PLACES).map(([value, label]) => new Option(label, value));
  }
  filter.replaceChildren(new Option("Todas las ubicaciones", ""), ...options());

  function makeRow(entry) {
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.phraseId = entry.id;
    const [text, place, active] = row.querySelectorAll("[name]");
    text.maxLength = model.MAX_TEXT;
    text.value = entry.text;
    place.replaceChildren(...options());
    place.value = entry.place;
    active.checked = entry.active;
    return row;
  }

  function showRows() {
    let visible = 0;
    for (const row of rows.children) {
      row.hidden = filter.value !== "" && row.querySelector('[name="place"]').value !== filter.value;
      if (!row.hidden) visible++;
    }
    $("brandPhraseEmpty").hidden = visible > 0;
    add.disabled = rows.children.length >= model.MAX_PHRASES;
  }

  function requestClose() { if (!busy) dialog.close(); }
  close.onclick = requestClose;
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    if (!dialog.open) $(openerId)?.focus({ preventScroll: true });
  });
  filter.onchange = showRows;
  add.onclick = () => {
    if (rows.children.length >= model.MAX_PHRASES) return;
    const row = makeRow({ id: newId(), place: filter.value || "hero", text: "", active: true });
    rows.append(row);
    showRows();
    row.querySelector("input").focus();
  };
  rows.onclick = (event) => {
    const button = event.target.closest("[data-remove-phrase]");
    if (!button) return;
    button.closest("li").remove();
    showRows();
    add.focus();
  };
  rows.oninput = (event) => event.target.setCustomValidity?.("");
  rows.onchange = (event) => {
    if (event.target.name !== "place" || !filter.value) return;
    filter.value = event.target.value;
    showRows();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const entries = [];
    for (const row of rows.children) {
      const [text, place, active] = row.querySelectorAll("[name]");
      if (!window.BarrioShared.clean(text.value, model.MAX_TEXT).trim()) {
        filter.value = place.value;
        showRows();
        text.setCustomValidity("Escribe una frase o quita este renglón.");
        text.reportValidity();
        return;
      }
      entries.push({ id: row.dataset.phraseId, text: text.value, place: place.value, active: active.checked });
    }
    busy = close.disabled = submit.disabled = body.inert = true;
    status.textContent = "Guardando…";
    try {
      const phrases = model.normalize(entries);
      revision = await save(phrases, revision);
      const scrollTop = body.scrollTop;
      rows.replaceChildren(...phrases.map(makeRow));
      showRows();
      body.scrollTop = scrollTop;
      status.textContent = "Frases guardadas.";
    } catch (error) {
      status.textContent = error.code === "phrases-conflict"
        ? "Otra sesión cambió las frases. Cierra y abre el editor para cargar la versión actual."
        : "No se pudieron guardar las frases. Vuelve a intentarlo.";
    } finally {
      busy = close.disabled = submit.disabled = body.inert = false;
      if (dialog.open) submit.focus({ preventScroll: true });
    }
  };
  form.noValidate = true;

  window.BarrioPhraseEditor = Object.freeze({
    open(menu, onSave, createId) {
      if (dialog.open || busy) return;
      openerId = document.activeElement?.id;
      save = onSave;
      newId = createId;
      revision = menu.brandPhrasesRevision || "";
      filter.value = "";
      status.textContent = "";
      rows.replaceChildren(...model.normalize(menu.brandPhrases).map(makeRow));
      showRows();
      dialog.showModal();
      body.scrollTop = 0;
      filter.focus();
    },
    close() { dialog.close(); },
  });
})();
