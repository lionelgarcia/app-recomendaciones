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
            <label>Portada (URL)
              <input name="edit-cover" type="url" maxlength="2048" value="${escapeHtml(item.portada || "")}" placeholder="https://ejemplo.com/portada.jpg">
            </label>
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
    const coverUrl = safeImageUrl(item.portada);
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

  const { data, error } = await supabaseClient
    .from("recomendacione")
    .update({
      titulo: form.elements["edit-title"].value.trim(),
      genero: form.elements["edit-genre"].value,
      tipo: form.elements["edit-type"].value,
      puntuacion: Number(form.elements["edit-score"].value),
      fecha_lanzamiento: form.elements["edit-release-date"].value,
      portada: form.elements["edit-cover"].value.trim(),
      motivo: form.elements["edit-reason"].value.trim(),
      favorito: form.elements["edit-favorite"].checked
    })
    .eq("id", itemId)
    .eq("user_id", currentSession.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    window.alert(error.message || "No pudimos guardar los cambios.");
    submitButton.disabled = false;
    return;
  }
  if (!data) {
    window.alert("No se encontró la recomendación o no tenés permiso para editarla.");
    await loadRecommendations();
    return;
  }

  editingRecommendationId = null;
  await loadRecommendations();
});

recommendationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = document.getElementById("recommendation-submit");
  submitButton.disabled = true;
  setMessage(recommendationMessage, "Publicando…");

  try {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData.session;
    if (!session) throw new Error("Necesitás iniciar sesión para publicar.");

    const { error } = await supabaseClient
      .from("recomendacione")
      .insert({
        titulo: document.getElementById("title").value.trim(),
        genero: document.getElementById("genero").value,
        tipo: document.getElementById("tipo").value,
        puntuacion: Number(document.getElementById("score").value),
        fecha_lanzamiento: document.getElementById("fecha-lanzamiento").value,
        portada: document.getElementById("portada").value.trim(),
        motivo: document.getElementById("reason").value.trim(),
        favorito: document.getElementById("favorito").checked,
        user_email: session.user.email,
        user_id: session.user.id
      });
    if (error) throw error;

    recommendationForm.reset();
    setMessage(recommendationMessage, "¡Recomendación publicada!", true);
    await loadRecommendations();
  } catch (error) {
    setMessage(recommendationMessage, error.message || "No pudimos publicar la recomendación.");
  } finally {
    submitButton.disabled = false;
  }
});
