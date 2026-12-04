const authView = document.getElementById("auth-view");
const appView = document.getElementById("app-view");
const sessionBar = document.getElementById("session-bar");
const sessionEmail = document.getElementById("session-email");
const sessionAvatar = document.getElementById("session-avatar");
const authForm = document.getElementById("auth-form");
const authMessage = document.getElementById("auth-message");
const nameField = document.getElementById("name-field");
const fullName = document.getElementById("full-name");
const email = document.getElementById("email");
const password = document.getElementById("password");
const authSubmit = document.getElementById("auth-submit");
const loginTab = document.getElementById("login-tab");
const registerTab = document.getElementById("register-tab");
const recommendationForm = document.getElementById("recommendation-form");
const recommendationMessage = document.getElementById("recommendation-message");
const recommendationList = document.getElementById("recommendations");
const searchInput = document.getElementById("recommendation-search");
const scoreFilter = document.getElementById("score-filter");
const coverInput = document.getElementById("portada-file");
const coverPreview = document.getElementById("cover-preview");

const COVER_BUCKET = "recomendaciones-portadas";
const MAX_COVER_SIZE = 5 * 1024 * 1024;
const COVER_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif"
};
const genres = [
  ["accion", "Acción"],
  ["aventura", "Aventura"],
  ["comedia", "Comedia"],
  ["drama", "Drama"],
  ["terror", "Terror"],
  ["romance", "Romance"],
  ["ciencia-ficcion", "Ciencia ficción"],
  ["animacion", "Animación"],
  ["documental", "Documental"],
  ["fantasia", "Fantasía"]
];
const contentTypes = [
  ["pelicula", "Película"],
  ["serie", "Serie"]
];

let authMode = "login";
let recommendations = [];
let currentSession = null;
let editingRecommendationId = null;

function updateFilePreview(image, file) {
  if (image.dataset.objectUrl === "true") {
    URL.revokeObjectURL(image.src);
    image.dataset.objectUrl = "";
  }
  if (!file) {
    const originalUrl = image.dataset.originalSrc;
    image.hidden = !originalUrl;
    if (originalUrl) image.src = originalUrl;
    else image.removeAttribute("src");
    return;
  }
  image.src = URL.createObjectURL(file);
  image.dataset.objectUrl = "true";
  image.hidden = false;
}

coverInput.addEventListener("change", () => {
  updateFilePreview(coverPreview, coverInput.files[0]);
});

function validateCoverFile(file) {
  if (!COVER_EXTENSIONS[file.type]) {
    throw new Error("El archivo debe ser una imagen JPG, PNG, WebP, GIF o AVIF.");
  }
  if (file.size > MAX_COVER_SIZE) {
    throw new Error("La imagen no puede superar los 5 MB.");
  }
}

async function uploadCover(file, userId) {
  validateCoverFile(file);
  const path = `${userId}/${crypto.randomUUID()}.${COVER_EXTENSIONS[file.type]}`;
  const { error } = await supabaseClient.storage
    .from(COVER_BUCKET)
    .upload(path, file, { cacheControl: "3600", contentType: file.type, upsert: false });
  if (error) throw error;

  const { data } = supabaseClient.storage.from(COVER_BUCKET).getPublicUrl(path);
  return { path, url: data.publicUrl };
}

async function removeUploadedCover(path) {
  const { error } = await supabaseClient.storage.from(COVER_BUCKET).remove([path]);
  if (error) throw error;
}

async function removeStoredCover(url, userId) {
  if (!url) return;
  const publicBase = new URL(supabaseClient.storage.from(COVER_BUCKET).getPublicUrl("").data.publicUrl);
  const coverUrl = new URL(url);
  const basePath = publicBase.pathname.endsWith("/") ? publicBase.pathname : `${publicBase.pathname}/`;
  if (coverUrl.origin !== publicBase.origin || !coverUrl.pathname.startsWith(basePath)) return;

  const path = decodeURIComponent(coverUrl.pathname.slice(basePath.length));
  if (!path.startsWith(`${userId}/`)) return;
  await removeUploadedCover(path);
}

function setMessage(element, message, isSuccess = false) {
  element.textContent = message;
  element.classList.toggle("success", isSuccess);
}

function setAuthMode(mode) {
  authMode = mode;
  const isRegister = mode === "register";
  loginTab.classList.toggle("is-active", !isRegister);
  registerTab.classList.toggle("is-active", isRegister);
  loginTab.setAttribute("aria-selected", String(!isRegister));
  registerTab.setAttribute("aria-selected", String(isRegister));
  nameField.hidden = !isRegister;
  fullName.required = isRegister;
  password.autocomplete = isRegister ? "new-password" : "current-password";
  authSubmit.textContent = isRegister ? "Crear mi cuenta" : "Iniciar sesión";
  setMessage(authMessage, "");
}

loginTab.addEventListener("click", () => setAuthMode("login"));
registerTab.addEventListener("click", () => setAuthMode("register"));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  setMessage(authMessage, authMode === "login" ? "Ingresando…" : "Creando cuenta…");

  try {
    if (authMode === "register") {
      const { data, error } = await supabaseClient.auth.signUp({
        email: email.value.trim(),
        password: password.value,
        options: { data: { full_name: fullName.value.trim() } }
      });
      if (error) throw error;

      if (!data.session) {
        setMessage(authMessage, "Cuenta creada. Revisá tu correo para confirmar la cuenta e iniciar sesión.", true);
      }
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value
      });
      if (error) throw error;
    }
  } catch (error) {
    setMessage(authMessage, error.message || "No pudimos procesar tu solicitud.");
  } finally {
    authSubmit.disabled = false;
  }
});

document.getElementById("sign-out-button").addEventListener("click", async () => {
  const button = document.getElementById("sign-out-button");
  button.disabled = true;
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
  } catch (error) {
    window.alert(error.message || "No pudimos cerrar la sesión.");
  } finally {
    button.disabled = false;
  }
});

function updateSession(session) {
  currentSession = session;
  const loggedIn = Boolean(session);
  authView.hidden = loggedIn;
  appView.hidden = !loggedIn;
  sessionBar.hidden = !loggedIn;

  if (loggedIn) {
    const userEmail = session.user.email || "Usuario";
    const displayName = session.user.user_metadata?.full_name || userEmail;
    sessionEmail.textContent = userEmail;
    sessionEmail.title = displayName === userEmail ? userEmail : displayName;
    sessionAvatar.textContent = displayName.charAt(0).toUpperCase();
    authForm.reset();
    setAuthMode("login");
    void loadRecommendations();
  } else {
    recommendations = [];
    editingRecommendationId = null;
    recommendationList.innerHTML = '<p class="empty-state">Iniciá sesión para ver las recomendaciones.</p>';
  }
}

supabaseClient.auth.onAuthStateChange((_event, session) => {
  window.setTimeout(() => updateSession(session), 0);
});

supabaseClient.auth.getSession().then(({ data, error }) => {
  if (error) {
    setMessage(authMessage, error.message || "No pudimos recuperar tu sesión.");
    return;
  }
  updateSession(data.session);
});

async function loadRecommendations() {
  recommendationList.innerHTML = '<p class="empty-state">Cargando recomendaciones…</p>';
  const { data, error } = await supabaseClient
    .from("recomendacione")
    .select("*");

  if (error) {
    recommendationList.innerHTML = `<p class="empty-state">No pudimos cargar las recomendaciones: ${escapeHtml(error.message)}</p>`;
    return;
  }

  recommendations = data || [];
  renderRecommendations();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderOptions(options, selectedValue) {
  return options.map(([value, label]) =>
    `<option value="${escapeHtml(value)}" ${value === selectedValue ? "selected" : ""}>${escapeHtml(label)}</option>`
  ).join("");
}

function getOptionLabel(options, value) {
  return options.find(([optionValue]) => optionValue === value)?.[1] || value;
}

function safeImageUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function formatReleaseDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("es-AR", { year: "numeric", month: "long", day: "numeric" });
}

function renderRecommendations() {
  recommendationList.querySelectorAll('.edit-cover-preview[data-object-url="true"]').forEach((image) => {
    URL.revokeObjectURL(image.src);
  });
  const query = searchInput.value.trim().toLowerCase();
  const filter = scoreFilter.value;
  const filtered = recommendations.filter((item) => {
    const score = Number(item.puntuacion) || 0;
    const matchesSearch =
      !query ||
      String(item.titulo || "").toLowerCase().includes(query) ||
      String(item.motivo || "").toLowerCase().includes(query) ||
      String(item.genero || "").toLowerCase().includes(query) ||
      String(item.tipo || "").toLowerCase().includes(query);
    const matchesFilter =
      filter === "all" ||
      (filter === "high" && score >= 8) ||
      (filter === "medium" && score >= 5 && score <= 7) ||
      (filter === "low" && score < 5);
    return matchesSearch && matchesFilter;
  });

  if (!filtered.length) {
    recommendationList.innerHTML = '<p class="empty-state">No encontramos recomendaciones con esos filtros.</p>';
    return;
  }

  recommendationList.innerHTML = filtered.map((item) => {
    const score = Number(item.puntuacion) || 0;
    const isOwner = item.user_id === currentSession?.user?.id;
    const coverUrl = safeImageUrl(item.portada);

    if (String(editingRecommendationId) === String(item.id) && isOwner) {
      return `
        <article class="recommendation-item recommendation-edit">
          <div class="score-ring" title="Puntuación">${score}</div>
          <form class="inline-edit-form" data-id="${escapeHtml(item.id)}">
            <label>Título
              <input name="edit-title" type="text" maxlength="120" value="${escapeHtml(item.titulo || "")}" required>
            </label>
            <label>Género
              <select name="edit-genre" required>
                <option value="">Elegí un género</option>
                ${renderOptions(genres, item.genero || "")}
              </select>
            </label>
            <label>Tipo
              <select name="edit-type" required>
                <option value="">Elegí una opción</option>
                ${renderOptions(contentTypes, item.tipo || "")}
              </select>
            </label>
            <label>Puntuación
              <select name="edit-score" required>
                ${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((value) =>
                  `<option value="${value}" ${value === score ? "selected" : ""}>${value}</option>`
                ).join("")}
              </select>
            </label>
            <label>Fecha de lanzamiento
              <input name="edit-release-date" type="date" value="${escapeHtml(item.fecha_lanzamiento || "")}" required>
            </label>
            <label class="edit-cover-field">Cambiar portada
              <input name="edit-cover-file" type="file" accept="image/*">
              <span class="field-hint">Elegí otra imagen para reemplazar la actual.</span>
            </label>
            ${coverUrl ? `<img class="edit-cover-preview" src="${escapeHtml(coverUrl)}" data-original-src="${escapeHtml(coverUrl)}" alt="Portada actual">` : ""}
            <label class="edit-reason-field">Reseña
              <textarea name="edit-reason" maxlength="1000" rows="3" required>${escapeHtml(item.motivo || "")}</textarea>
            </label>
            <label class="inline-checkbox">
              <input name="edit-favorite" type="checkbox" ${item.favorito === true ? "checked" : ""}>
              Recomendación destacada
            </label>
            <div class="edit-actions">
              <button class="button button-primary" type="submit">Guardar cambios</button>
              <button class="button button-quiet cancel-edit" type="button">Cancelar</button>
            </div>
          </form>
        </article>`;
    }

    const ownerActions = isOwner ? `
      <div class="owner-actions">
        <button class="icon-button edit-recommendation" type="button" data-id="${escapeHtml(item.id)}" aria-label="Editar ${escapeHtml(item.titulo)}">Editar</button>
        <button class="icon-button delete-recommendation" type="button" data-id="${escapeHtml(item.id)}" aria-label="Eliminar ${escapeHtml(item.titulo)}">Eliminar</button>
      </div>` : "";
    const author = item.user_email || "Comunidad";
    const cover = coverUrl
      ? `<img class="recommendation-cover" src="${escapeHtml(coverUrl)}" alt="Portada de ${escapeHtml(item.titulo || "la recomendación")}" loading="lazy">`
      : '<div class="recommendation-cover-placeholder" aria-hidden="true">✦</div>';
    const details = [
      item.genero ? getOptionLabel(genres, item.genero) : "",
      item.tipo ? getOptionLabel(contentTypes, item.tipo) : "",
      formatReleaseDate(item.fecha_lanzamiento)
    ]
      .filter(Boolean)
      .map(escapeHtml)
      .join(" · ");

    return `
      <article class="recommendation-item">
        ${cover}
        <div class="score-ring" title="${score} de 10">${score}</div>
        <div class="recommendation-copy">
          <div class="recommendation-title">
            <h4>${escapeHtml(item.titulo || "Sin título")}</h4>
            ${item.favorito === true ? '<span class="featured-badge">Destacada</span>' : ""}
          </div>
          ${details ? `<div class="recommendation-details">${details}</div>` : ""}
          <p>${escapeHtml(item.motivo || "Sin reseña")}</p>
          <div class="recommendation-meta">Recomendado por <strong>${escapeHtml(author)}</strong></div>
        </div>
        ${ownerActions}
      </article>`;
  }).join("");
}

searchInput.addEventListener("input", renderRecommendations);
scoreFilter.addEventListener("change", renderRecommendations);

recommendationList.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.name !== "edit-cover-file") return;

  const form = input.closest(".inline-edit-form");
  let preview = form.querySelector(".edit-cover-preview");
  if (!preview && input.files[0]) {
    preview = document.createElement("img");
    preview.className = "edit-cover-preview";
    preview.alt = "Vista previa de la nueva portada";
    input.closest(".edit-cover-field").insertAdjacentElement("afterend", preview);
  }
  if (preview) updateFilePreview(preview, input.files[0]);
});

recommendationList.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const editButton = target.closest(".edit-recommendation");
  const deleteButton = target.closest(".delete-recommendation");
  const cancelButton = target.closest(".cancel-edit");

  if (cancelButton) {
    editingRecommendationId = null;
    renderRecommendations();
    return;
  }

  if (editButton) {
    editingRecommendationId = editButton.dataset.id;
    renderRecommendations();
    return;
  }

  if (deleteButton) {
    const itemId = deleteButton.dataset.id;
    const item = recommendations.find((recommendation) => String(recommendation.id) === String(itemId));
    if (!item || item.user_id !== currentSession?.user?.id) return;
    if (!window.confirm(`¿Querés eliminar "${item.titulo}"?`)) return;

    deleteButton.disabled = true;
    const { data, error } = await supabaseClient
      .from("recomendacione")
      .delete()
      .eq("id", itemId)
      .eq("user_id", currentSession.user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      window.alert(error.message || "No pudimos eliminar la recomendación.");
      deleteButton.disabled = false;
      return;
    }
    if (!data) {
      window.alert("No se encontró la recomendación o no tenés permiso para eliminarla.");
      await loadRecommendations();
      return;
    }
    try {
      await removeStoredCover(item.portada, currentSession.user.id);
    } catch (error) {
      window.alert(`La recomendación se eliminó, pero no se pudo borrar su archivo de portada: ${error.message}`);
    }
    await loadRecommendations();
  }
});

recommendationList.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches(".inline-edit-form")) return;
  event.preventDefault();

  const itemId = form.dataset.id;
  const item = recommendations.find((recommendation) => String(recommendation.id) === String(itemId));
  if (!item || item.user_id !== currentSession?.user?.id) return;

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;

  let uploadedCover;
  try {
    const coverFile = form.elements["edit-cover-file"].files[0];
    if (coverFile) uploadedCover = await uploadCover(coverFile, currentSession.user.id);

    const { data, error } = await supabaseClient
      .from("recomendacione")
      .update({
        titulo: form.elements["edit-title"].value.trim(),
        genero: form.elements["edit-genre"].value,
        tipo: form.elements["edit-type"].value,
        puntuacion: Number(form.elements["edit-score"].value),
        fecha_lanzamiento: form.elements["edit-release-date"].value,
        portada: uploadedCover?.url || item.portada || "",
        motivo: form.elements["edit-reason"].value.trim(),
        favorito: form.elements["edit-favorite"].checked
      })
      .eq("id", itemId)
      .eq("user_id", currentSession.user.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      const updateError = error || new Error("No se encontró la recomendación o no tenés permiso para editarla.");
      if (uploadedCover) {
        try {
          await removeUploadedCover(uploadedCover.path);
        } catch (cleanupError) {
          throw new Error(`${updateError.message} No se pudo limpiar la portada nueva: ${cleanupError.message}`);
        }
      }
      throw updateError;
    }

    let cleanupWarning = "";
    if (uploadedCover && item.portada) {
      try {
        await removeStoredCover(item.portada, currentSession.user.id);
      } catch (error) {
        cleanupWarning = `Cambios guardados, pero no se pudo borrar la portada anterior: ${error.message}`;
      }
    }

    editingRecommendationId = null;
    await loadRecommendations();
    if (cleanupWarning) window.alert(cleanupWarning);
  } catch (error) {
    window.alert(error.message || "No pudimos guardar los cambios.");
    submitButton.disabled = false;
  }
});

recommendationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = document.getElementById("recommendation-submit");
  submitButton.disabled = true;
  setMessage(recommendationMessage, "Publicando…");
  let uploadedCover;

  try {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData.session;
    if (!session) throw new Error("Necesitás iniciar sesión para publicar.");
    const coverFile = coverInput.files[0];
    if (coverFile) uploadedCover = await uploadCover(coverFile, session.user.id);

    const { error } = await supabaseClient
      .from("recomendacione")
      .insert({
        titulo: document.getElementById("title").value.trim(),
        genero: document.getElementById("genero").value,
        tipo: document.getElementById("tipo").value,
        puntuacion: Number(document.getElementById("score").value),
        fecha_lanzamiento: document.getElementById("fecha-lanzamiento").value,
        portada: uploadedCover?.url || "",
        motivo: document.getElementById("reason").value.trim(),
        favorito: document.getElementById("favorito").checked,
        user_email: session.user.email,
        user_id: session.user.id
      });
    if (error) {
      if (uploadedCover) {
        try {
          await removeUploadedCover(uploadedCover.path);
        } catch (cleanupError) {
          throw new Error(`${error.message} No se pudo limpiar la portada subida: ${cleanupError.message}`);
        }
      }
      throw error;
    }

    recommendationForm.reset();
    updateFilePreview(coverPreview, null);
    setMessage(recommendationMessage, "¡Recomendación publicada!", true);
    await loadRecommendations();
  } catch (error) {
    setMessage(recommendationMessage, error.message || "No pudimos publicar la recomendación.");
  } finally {
    submitButton.disabled = false;
  }
});
