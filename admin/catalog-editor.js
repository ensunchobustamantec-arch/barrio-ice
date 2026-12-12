(() => {
  "use strict";
  const model = window.BarrioCatalog;
  const { esc, fmt } = window.BarrioShared;
  const $ = (id) => document.getElementById(id);
  const dialog = $("catalogEditor"), entryDialog = $("catalogEntryEditor");
  const list = $("catalogEditorList"), form = $("catalogEntryForm"), fields = $("catalogEntryFields");
  const actions = dialog.querySelector(".site-editor-save");
  let data, baseline, menu, save, uploadPhoto, makeId, current, revision;
  let photos;
  let view = "products", filter = "", selected = new Set(), saving = false;
  const groups = Object.keys(model.TYPES);
  const kindLabels = { cat: "Granizado", bebidas: "Bebida o acompañante", combos: "Combo" };
  const days = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const check = (name, title, enabled, value = "") => '<label class="check"><input type="checkbox" name="' +
    name + '" value="' + esc(value) + '"' + (enabled ? " checked" : "") + "> " + title + "</label>";
  const input = (name, title, value, attrs = "") => '<label class="field"><span>' + title + '</span><input name="' +
    name + '" value="' + esc(value ?? "") + '" ' + attrs + "></label>";
  const opt = (value, label, currentValue) => '<option value="' + esc(value) + '"' +
    (value === currentValue ? " selected" : "") + ">" + esc(label) + "</option>";
  const select = (name, title, options) => '<label class="field"><span>' + title + '</span><select name="' + name + '">' + options + "</select></label>";
  const button = (action, title, attrs = "") => '<button class="secondary" type="button" data-catalog-action="' +
    action + '" ' + attrs + ">" + title + "</button>";
  const all = () => groups.flatMap((group) => data[group].map((item) => ({ item, group })));
  const ordered = () => all().sort((a, b) => a.item.order - b.item.order);
  const filteredProducts = () => ordered().filter(({ item }) => !filter || item.categoryId === filter);
  const nextOrder = () => (ordered().at(-1)?.item.order ?? -1) + 1;
  const find = (id) => all().find(({ item }) => item.id === id);
  const category = (id) => data.categories.find((row) => row.id === id);
  const variants = (item, group) => model.presentations(item, group, menu).map(({ id, label, dailySize, price, active }) =>
    dailySize ? { id, label, dailySize, active } : { id, label, price, active });

  function productRows() {
    const rows = filteredProducts();
    return rows.map(({ item, group }, index) => {
      const labels = item.presentations.map((variant) => (variant.label || "Única") + " · " +
        (variant.dailySize ? "precio del día" : variant.price === null ? "sin precio" : fmt(variant.price)));
      return '<article class="catalog-editor-row" data-product-id="' + esc(item.id) + '">' +
        check("picked", '<span class="catalog-sr-only">Seleccionar ' + esc(item.n) + "</span>", selected.has(item.id), item.id) +
        '<div><strong>' + esc(item.n) + '</strong><small>' + esc(category(item.categoryId)?.name || kindLabels[group]) +
        " · " + (item.active === false ? "Oculto" : item.soldOut ? "Agotado" : "Visible") +
        (model.adult(item) ? " · +18" : "") + '</small><small>' + esc(labels.join(" / ")) + "</small></div>" +
        '<div class="catalog-row-actions">' +
        button("move-up", "↑", 'aria-label="Subir ' + esc(item.n) + '"' + (index === 0 ? " disabled" : "")) +
        button("move-down", "↓", 'aria-label="Bajar ' + esc(item.n) + '"' + (index === rows.length - 1 ? " disabled" : "")) +
        button("stock", item.soldOut ? "Disponible" : "Agotado", 'aria-pressed="' + Boolean(item.soldOut) + '"') +
        button("edit", "Editar", 'aria-label="Editar ' + esc(item.n) + '"') + "</div></article>";
    }).join("");
  }

  function renderList() {
    dialog.querySelectorAll("[data-catalog-view]").forEach((node) =>
      node.setAttribute("aria-pressed", String(node.dataset.catalogView === view)));
    if (view === "categories") {
      list.innerHTML = '<div class="catalog-editor-toolbar"><h3>Categorías</h3>' + button("new-category", "Nueva categoría") + '</div>' +
        '<div class="catalog-editor-list">' + data.categories.map((item, index) =>
          '<article class="catalog-editor-row" data-category-row="' + esc(item.id) + '">' +
          '<span class="catalog-editor-swatch" style="background:' + item.color + '" aria-hidden="true"></span>' +
          '<div><strong>' + esc([item.icon, item.name].filter(Boolean).join(" ")) + "</strong><small>" +
          (item.active ? "Activa" : "Inactiva") + " · " + all().filter(({ item: product }) => product.categoryId === item.id).length + " productos</small></div>" +
          '<div class="catalog-row-actions">' + button("move-up", "↑", 'aria-label="Subir ' + esc(item.name) + '"' + (!index ? " disabled" : "")) +
          button("move-down", "↓", 'aria-label="Bajar ' + esc(item.name) + '"' + (index === data.categories.length - 1 ? " disabled" : "")) +
          button("duplicate-category", "Duplicar", 'aria-label="Duplicar ' + esc(item.name) + '"') +
          button("edit-category", "Editar", 'aria-label="Editar ' + esc(item.name) + '"') + "</div></article>").join("") + "</div>";
      return;
    }
    list.innerHTML = '<div class="catalog-editor-toolbar"><h3>Productos</h3>' + button("new", "Nuevo producto") + "</div>" +
      select("categoryFilter", "Filtrar categoría", opt("", "Todas", filter) + data.categories.map((row) => opt(row.id, row.name, filter)).join("")) +
      '<div id="catalogBulk" class="catalog-bulk"></div><div class="catalog-editor-list">' +
      (productRows() || "<p>Esta categoría aún no tiene productos.</p>") + "</div>";
    renderBulk();
  }

  function renderBulk() {
    const host = $("catalogBulk");
    if (!host) return;
    const rows = all().filter(({ item }) => selected.has(item.id));
    const names = [...new Set(rows.flatMap(({ item }) => item.presentations.map((variant) => variant.label || "Única")))];
    host.innerHTML = '<small>' + rows.length + ' seleccionados</small>' + (rows.length
      ? '<div class="catalog-row-actions">' + button("bulk-stock", "Marcar agotados") + button("bulk-available", "Marcar disponibles") +
        button("bulk-duplicate", "Duplicar") + '</div><div class="catalog-bulk-price">' +
        select("bulkPresentation", "Presentación", names.map((label) => opt(label, label)).join("")) +
        input("bulkPrice", "Nuevo precio en COP", "", 'type="number" min="0" max="' + model.MAX_PRICE + '" step="1" inputmode="numeric"') +
        button("bulk-price", "Cambiar precios") + "</div>"
      : "");
  }

  function variantRow(variant = { id: makeId(), label: "", active: true }) {
    const options = [["", "Precio fijo (COP)"], ...window.BarrioDailyPricing.getSizes(menu).map((size) => [size, "Precio del día · " + size])];
    return '<div class="catalog-variant" data-variant-id="' + esc(variant.id) + '">' +
      input("variantLabel", "Presentación", variant.label, 'maxlength="30" placeholder="Ej. Botella"') +
      '<label class="field" data-variant-daily><span>Origen del precio</span><select name="dailySize">' +
      options.map(([id, label]) => opt(id, label, variant.dailySize || "")).join("") + "</select></label>" +
      input("variantPrice", "Precio fijo en COP", variant.price, 'type="number" min="0" max="' + model.MAX_PRICE + '" step="1" inputmode="numeric"') +
      check("variantActive", "Disponible", variant.active !== false) +
      '<button class="secondary" data-entry-action="remove-variant" type="button">Quitar presentación</button></div>';
  }

  function syncEntry() {
    const slush = form.elements.group?.value === "cat";
    const schedule = fields.querySelector("[data-flavor-options]");
    if (schedule) schedule.hidden = !slush;
    for (const row of fields.querySelectorAll(".catalog-variant")) {
      row.querySelector("[data-variant-daily]").hidden = !slush;
      const price = row.querySelector('[name="variantPrice"]');
      const usesDaily = slush && !!row.querySelector('[name="dailySize"]').value;
      price.disabled = usesDaily;
      price.closest("label").hidden = usesDaily;
      price.required = !usesDaily;
    }
  }

  async function preparePhoto(file) {
    const image = new Image();
    image.src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    await image.decode();
    const canvas = document.createElement("canvas");
    const draw = canvas.getContext("2d");
    canvas.width = canvas.height = 1;
    const mime = canvas.toDataURL("image/webp").startsWith("data:image/webp;") ? "image/webp" : "image/jpeg";
    const prefix = `data:${mime};base64,`;
    for (const [limit, quality] of [[768, .78], [768, .62], [512, .66], [320, .62]]) {
      const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      if (mime === "image/jpeg") {
        draw.fillStyle = "#fff";
        draw.fillRect(0, 0, canvas.width, canvas.height);
      }
      draw.drawImage(image, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL(mime, quality);
      if (photo.startsWith(prefix) && photo.length - prefix.length <= model.MAX_PHOTO_LENGTH) return photo;
    }
    throw new Error("photo-format");
  }

  function showPhoto() {
    const preview = $("catalogPhotoPreview");
    preview.hidden = !current.image;
    if (current.image) preview.src = current.image;
    else preview.removeAttribute("src");
    $("removeCatalogPhoto").hidden = !current.image;
  }

  async function choosePhoto(input) {
    const file = input.files?.[0];
    if (!file) return;
    const editing = current;
    const apply = form.querySelector('button[type="submit"]');
    const remove = $("removeCatalogPhoto");
    input.disabled = apply.disabled = remove.disabled = true;
    editMessage("Preparando foto…");
    try {
      if (file.size > 20_000_000) {
        editMessage("Elige una foto de hasta 20 MB.");
        return;
      }
      const image = await preparePhoto(file);
      if (!entryDialog.open || current !== editing) return;
      current.image = image;
      showPhoto();
      editMessage("");
    } catch {
      if (entryDialog.open && current === editing) editMessage("No pudimos leer la foto. Prueba con un JPG, PNG o WebP.");
    } finally {
      input.value = "";
      input.disabled = remove.disabled = false;
      if (current === editing) apply.disabled = false;
    }
  }

  function editProduct(row) {
    const group = row?.group || "bebidas";
    const item = row?.item || { n: "", categoryId: filter || "drinks", active: false, presentations: [] };
    const savedPhoto = item.image || item.imagen;
    current = { mode: "product", row, image: photos.get(savedPhoto) || model.photo(savedPhoto) };
    $("catalogEntryTitle").textContent = row ? "Editar producto" : "Nuevo producto";
    $("discardCatalogEntry").hidden = !row;
    const categoryOptions = data.categories.map((entry) => opt(entry.id, entry.name, item.categoryId)).join("");
    fields.innerHTML = '<div class="catalog-entry-grid">' +
      input("title", "Nombre", item.n, 'maxlength="50" required') +
      select("group", "Tipo de producto", groups.map((id) => opt(id, kindLabels[id], group)).join("")) +
      select("category", "Categoría", categoryOptions) +
      input("color", "Color de selección", item.color || item.c || category(item.categoryId)?.color || "#5bc0eb", 'type="color"') +
      check("inheritColor", "Usar color de la categoría", !model.hex(item.color || item.c)) + "</div>" +
      '<fieldset class="catalog-editor-fieldset"><legend>Foto del producto</legend>' +
      '<label class="field"><span>Elegir foto de la galería</span><input name="photoFile" type="file" accept="image/*"></label>' +
      '<div class="catalog-row-actions"><img id="catalogPhotoPreview" class="catalog-photo-preview" alt="Vista previa de la foto" hidden>' +
      '<button id="removeCatalogPhoto" class="secondary" data-entry-action="remove-photo" type="button" hidden>Quitar foto</button></div></fieldset>' +
      '<label class="field"><span>Descripción</span><textarea name="description" maxlength="160" rows="2">' + esc(item.d || "") + '</textarea></label>' +
      '<div class="catalog-row-actions">' + check("active", "Visible en la carta", item.active !== false) +
      check("sold", "Agotado", item.soldOut) + check("adult", "Solo mayores de 18", model.adult(item)) + "</div>" +
      '<fieldset class="catalog-editor-fieldset"><legend>Etiquetas</legend><div class="catalog-row-actions">' +
      model.TAGS.map((tag) => check("tag", tag, item.tags?.includes(tag), tag)).join("") + "</div></fieldset>" +
      '<fieldset class="catalog-editor-fieldset" data-flavor-options><legend>Sabores por día</legend><div class="catalog-row-actions">' +
      days.map((day, index) => check("day", day, data.dias[index]?.includes(item.n), String(index))).join("") + "</div>" +
      select("cupStyle", "Estilo del vaso", opt("white", "Blanco", item.cupStyle || "white") + opt("black", "Negro Venom", item.cupStyle)) + "</fieldset>" +
      '<h3>Presentaciones</h3><div class="catalog-variant-list">' +
      (item.presentations.length ? item.presentations.map(variantRow).join("") : variantRow()) + '</div>' +
      '<button class="secondary" data-entry-action="add-variant" type="button">Añadir presentación</button>';
    form.elements.group.disabled = Boolean(row);
    showPhoto();
    showEntry();
    syncEntry();
  }

  function editCategory(item) {
    current = { mode: "category", item };
    $("catalogEntryTitle").textContent = item ? "Editar categoría" : "Nueva categoría";
    $("discardCatalogEntry").hidden = !item;
    fields.innerHTML = input("title", "Nombre", item?.name, 'required maxlength="50"') +
      input("icon", "Ícono o emoji", item?.icon, 'maxlength="12"') +
      input("color", "Color", item?.color || "#5bc0eb", 'type="color"') + check("active", "Activa", item?.active !== false);
    showEntry();
  }

  function showEntry() {
    form.querySelector('button[type="submit"]').disabled = false;
    $("catalogEntryStatus").textContent = "";
    entryDialog.showModal();
  }

  function uniqueName(raw, rows, field, limit = 50) {
    let counter = 1, name;
    do {
      const suffix = counter === 1 ? " · copia" : " · copia " + counter;
      name = raw.slice(0, limit - suffix.length) + suffix;
      counter += 1;
    } while (rows.some((row) => row[field].toLocaleLowerCase("es") === name.toLocaleLowerCase("es")));
    return name;
  }

  function editMessage(text) {
    $("catalogEntryStatus").textContent = text;
  }

  function move(rows, item, action) {
    const index = rows.indexOf(item), next = index + (action === "move-up" ? -1 : 1);
    if (rows[next]) [rows[next], rows[index]] = [rows[index], rows[next]];
  }

  function renameSchedule(oldName, name, activeDays) {
    for (const [day, values] of Object.entries(data.dias)) {
      const next = values.filter((value) => value !== oldName && value !== name);
      if (activeDays.includes(day)) next.push(name);
      data.dias[day] = next;
    }
    for (const [day, values] of Object.entries(data.agotados)) {
      data.agotados[day] = oldName !== name ? values.flatMap((value) => value === oldName ? (name ? [name] : []) : [value]) : values;
    }
  }

  function changeEntry(event) {
    event.preventDefault();
    if (form.querySelector('button[type="submit"]').disabled) return;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const title = model.text(values.get("title"), 50);
    if (!title) return editMessage("Escribe un nombre.");
    if (current.mode === "category") {
      if (data.categories.some((row) => row !== current.item && row.name.toLowerCase() === title.toLowerCase()))
        return editMessage("Ya existe una categoría con ese nombre.");
      const next = { id: current.item?.id || makeId(), name: title, icon: model.text(values.get("icon"), 6),
        color: values.get("color"), active: values.has("active") };
      if (current.item) Object.assign(current.item, next);
      else data.categories.push(next);
    } else {
      const before = current.row?.item;
      const group = current.row?.group || values.get("group");
      if (!category(values.get("category"))) return editMessage("Crea una categoría antes de guardar el producto.");
      if (group === "cat" && title.length > 30) return editMessage("El nombre de un granizado admite hasta 30 caracteres.");
      if (data[group].some((row) => row !== before && row.n.toLowerCase() === title.toLowerCase()))
        return editMessage("Ya existe un producto con ese nombre y tipo.");
      const labels = new Set();
      const rows = [...fields.querySelectorAll(".catalog-variant")];
      if (!rows.length) return editMessage("Añade al menos una presentación.");
      const presentations = [];
      for (const row of rows) {
        const name = row.querySelector('[name="variantLabel"]');
        const dailySize = group === "cat" ? row.querySelector('[name="dailySize"]').value : "";
        const label = model.text(name.value, 30);
        const price = row.querySelector('[name="variantPrice"]').valueAsNumber;
        if ((!label && (rows.length > 1 || group === "cat")) || labels.has(label.toLowerCase())) {
          name.focus();
          return editMessage("Asigna un nombre distinto a cada presentación.");
        }
        if (!dailySize && (!Number.isSafeInteger(price) || price < 0 || price > model.MAX_PRICE))
          return editMessage("Escribe un precio entero en COP por presentación.");
        labels.add(label.toLowerCase());
        presentations.push({ id: row.dataset.variantId, label, active: row.querySelector('[name="variantActive"]').checked,
          ...(dailySize ? { dailySize } : { price }) });
      }
      const adult = values.has("adult"), color = values.has("inheritColor") ? "" : values.get("color");
      const next = {
        ...before, id: before?.id || makeId(), n: title, order: before?.order ?? nextOrder(),
        d: model.text(values.get("description"), 160),
        categoryId: values.get("category"), color, image: model.photo(current.image), active: values.has("active"),
        soldOut: values.has("sold"), tags: values.getAll("tag"), restringido_18: adult, adulto: adult, presentations,
      };
      if (current.image.startsWith("data:image/")) {
        next.image = photos.get(before?.image) === current.image ? before.image : "draft:" + makeId();
        photos.set(next.image, current.image);
      }
      delete next.imagen;
      if (group === "cat") {
        next.l = adult;
        next.c = color;
        next.cupStyle = values.get("cupStyle");
        renameSchedule(before?.n, title, values.getAll("day"));
      } else next.p = presentations[0].price;
      if (before) Object.assign(before, next);
      else data[group].push(next);
    }
    entryDialog.close();
    renderList();
  }

  function deleteEntry() {
    if (current.mode === "category") {
      if (all().some(({ item }) => item.categoryId === current.item.id))
        return editMessage("Mueve los productos a otra categoría antes de eliminarla.");
      if (!confirm("¿Eliminar esta categoría de la carta?")) return;
      data.categories = data.categories.filter((item) => item !== current.item);
      if (filter === current.item.id) filter = "";
    } else {
      if (!confirm("¿Eliminar este producto de la carta?")) return;
      const { group, item } = current.row;
      data[group] = data[group].filter((product) => product !== item);
      selected.delete(item.id);
      if (group === "cat") renameSchedule(item.n, "", []);
    }
    entryDialog.close();
    renderList();
  }

  form.addEventListener("submit", changeEntry);
  form.addEventListener("change", (event) => {
    if (event.target.name === "photoFile") void choosePhoto(event.target);
    else syncEntry();
  });
  form.addEventListener("input", (event) => {
    if (event.target.name === "color" && form.elements.inheritColor) form.elements.inheritColor.checked = false;
  });
  entryDialog.addEventListener("click", (event) => {
    const target = event.target.closest("[data-entry-action]");
    switch (target?.dataset.entryAction) {
      case "close": entryDialog.close(); break;
      case "delete": deleteEntry(); break;
      case "remove-photo": current.image = ""; showPhoto(); editMessage(""); break;
      case "add-variant":
        fields.querySelector(".catalog-variant-list").insertAdjacentHTML("beforeend", variantRow());
        syncEntry();
        fields.querySelector(".catalog-variant:last-child input").focus();
        break;
      case "remove-variant": target.closest(".catalog-variant").remove(); break;
    }
  });

  function bulk(action) {
    const rows = all().filter(({ item }) => selected.has(item.id));
    if (action === "bulk-price") {
      const field = list.querySelector('[name="bulkPrice"]');
      if (field.value === "" || !field.reportValidity()) return field.focus();
      const name = list.querySelector('[name="bulkPresentation"]').value;
      rows.forEach(({ item, group }) => {
        const variant = item.presentations.find((entry) => (entry.label || "Única") === name);
        if (!variant) return;
        delete variant.dailySize;
        variant.price = field.valueAsNumber;
        if (group !== "cat") item.p = item.presentations[0].price;
      });
    } else if (action === "bulk-duplicate") {
      rows.forEach(({ item, group }) => {
        const copy = structuredClone(item);
        copy.id = makeId();
        copy.n = uniqueName(item.n, data[group], "n", group === "cat" ? 30 : 50);
        copy.active = false;
        copy.order = nextOrder();
        data[group].push(copy);
      });
      selected.clear();
    } else rows.forEach(({ item }) => { item.soldOut = action === "bulk-stock"; });
  }

  dialog.addEventListener("change", (event) => {
    const field = event.target;
    if (field.name === "categoryFilter") {
      filter = field.value;
      selected.clear();
      renderList();
    }
    if (field.name === "picked") {
      if (field.checked) selected.add(field.value);
      else selected.delete(field.value);
      renderBulk();
    }
  });

  dialog.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target || saving) return;
    const action = target.dataset.catalogAction;
    if (target.dataset.catalogView) { view = target.dataset.catalogView; renderList(); return; }
    const categoryRow = category(target.closest("[data-category-row]")?.dataset.categoryRow);
    const productRow = find(target.closest("[data-product-id]")?.dataset.productId);
    switch (action) {
      case "close": dialog.close(); return;
      case "save": publish(); return;
      case "new": editProduct(); return;
      case "edit": editProduct(productRow); return;
      case "new-category": editCategory(); return;
      case "edit-category": editCategory(categoryRow); return;
      case "duplicate-category":
        data.categories.push({ ...categoryRow, id: makeId(), name: uniqueName(categoryRow.name, data.categories, "name"), active: false });
        break;
      case "move-up":
      case "move-down":
        if (categoryRow) move(data.categories, categoryRow, action);
        else {
          const rows = filteredProducts();
          const item = productRow.item;
          const other = rows[rows.findIndex((row) => row.item === item) + (action === "move-up" ? -1 : 1)]?.item;
          if (other) [item.order, other.order] = [other.order, item.order];
        }
        break;
      case "stock": productRow.item.soldOut = !productRow.item.soldOut; break;
      default:
        if (!action?.startsWith("bulk-")) return;
        bulk(action);
    }
    renderList();
  });

  async function publish() {
    const status = $("catalogEditorStatus");
    data.alcoholWarning = model.warning({ alcoholWarning: $("editAlcoholWarning").value });
    if (JSON.stringify(data) === baseline) { status.textContent = "No hay cambios para guardar."; return; }
    saving = true;
    list.inert = actions.inert = true;
    status.textContent = "Guardando carta…";
    try {
      const pending = new Map(all().map(({ item }) => [item.image, photos.get(item.image)]).filter(([, image]) => image));
      for (const [draft, image] of pending) {
        status.textContent = "Subiendo fotos…";
        const url = await uploadPhoto(image);
        all().filter(({ item }) => item.image === draft).forEach(({ item }) => { item.image = url; });
        photos.delete(draft);
      }
      status.textContent = "Guardando carta…";
      const result = await save(data, revision);
      revision = result.revisionKey;
      menu = result.menu;
      baseline = JSON.stringify(data);
      status.textContent = "Carta publicada.";
    } catch (error) {
      status.textContent = {
        "catalog-conflict": "La carta se actualizó mientras editabas. Anota tus cambios antes de cerrar y abre el editor de nuevo.",
        "photo-forbidden": "Vuelve a iniciar sesión como dueño para publicar la foto.",
        "photo-unavailable": "No pudimos subir la foto. Puedes volver a pulsar Guardar carta.",
        "photo-invalid": "No pudimos publicar la foto. Selecciona otra desde la galería.",
      }[error.code] || "No pudimos guardar la carta. Revisa la conexión e inténtalo de nuevo.";
    } finally {
      saving = false;
      list.inert = actions.inert = false;
    }
  }
  dialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });

  window.BarrioCatalogEditor = {
    open(config, onSave, newId, onUploadPhoto) {
      if (dialog.open || saving) return;
      menu = config;
      save = onSave;
      makeId = newId;
      uploadPhoto = onUploadPhoto;
      photos = new Map();
      revision = model.revisionKey(config);
      data = { ...Object.fromEntries(groups.map((group) => [group, structuredClone(config[group])])), categories: model.categories(config),
        dias: Object.assign(Object.fromEntries(days.map((_, index) => [index, []])), structuredClone(config.dias || {})),
        agotados: structuredClone(config.agotados || {}), alcoholWarning: model.warning(config) };
      for (const group of groups) data[group] = data[group].map((item) => ({
        ...item, id: item.id || makeId(), categoryId: model.categoryId(item, group), presentations: variants(item, group),
      }));
      all().sort((a, b) => (a.item.order ?? Infinity) - (b.item.order ?? Infinity))
        .forEach(({ item }, index) => { item.order = index; });
      baseline = JSON.stringify(data);
      selected.clear();
      view = "products";
      filter = "";
      $("editAlcoholWarning").value = data.alcoholWarning;
      $("catalogEditorStatus").textContent = "";
      renderList();
      dialog.showModal();
    },
    close() { entryDialog.close(); dialog.close(); },
  };
})();
