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

let authMode = "login";
let recommendations = [];
let currentSession = null;
let editingRecommendationId = null;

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
  authMessage.textContent = "";
  authMessage.className = "form-message";
}

loginTab.addEventListener("click", () => setAuthMode("login"));
registerTab.addEventListener("click", () => setAuthMode("register"));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  authMessage.textContent = authMode === "login" ? "Ingresando…" : "Creando cuenta…";

  try {
    if (authMode === "register") {
      const { error } = await supabaseClient.auth.signUp({
        email: email.value.trim(),
        password: password.value,
        options: { data: { full_name: fullName.value.trim() } }
      });
      if (error) throw error;
      authMessage.className = "form-message success";
      authMessage.textContent = "Cuenta creada. Revisá tu correo para confirmar la cuenta.";
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value
      });
      if (error) throw error;
    }
  } catch (error) {
    authMessage.className = "form-message";
    authMessage.textContent = error.message || "No pudimos procesar tu solicitud.";
  } finally {
    authSubmit.disabled = false;
  }
});

document.getElementById("sign-out-button").addEventListener("click", async () => {
  await supabaseClient.auth.signOut();
});

async function updateSession(session) {
  currentSession = session;
  const loggedIn = Boolean(session);
  authView.hidden = loggedIn;
  appView.hidden = !loggedIn;
  sessionBar.hidden = !loggedIn;

  if (loggedIn) {
    const userEmail = session.user.email || "Usuario";
    const displayName = session.user.user_metadata?.full_name || userEmail;
    sessionEmail.textContent = displayName;
    sessionAvatar.textContent = displayName.charAt(0).toUpperCase();
    authForm.reset();
    setAuthMode("login");
    await loadRecommendations();
  } else {
    recommendations = [];
    recommendationList.innerHTML = '<p class="empty-state">Iniciá sesión para ver las recomendaciones.</p>';
  }
}

supabaseClient.auth.onAuthStateChange((_event, session) => {
  updateSession(session);
});

async function loadRecommendations() {
  recommendationList.innerHTML = '<p class="empty-state">Cargando recomendaciones…</p>';
  const { data, error } = await supabaseClient
    .from("recomendacione")
    .select("*");

  if (error) {
    recommendationList.innerHTML = '<p class="empty-state">No pudimos cargar las recomendaciones.</p>';
    return;
  }

  recommendations = data || [];
  renderRecommendations();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderRecommendations() {
  const query = searchInput.value.trim().toLowerCase();
  const filter = scoreFilter.value;
  const filtered = recommendations.filter((item) => {
    const score = Number(item.puntuacion) || 0;
    const matchesSearch =
      !query ||
      String(item.titulo || "").toLowerCase().includes(query) ||
      String(item.motivo || "").toLowerCase().includes(query);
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
    const ownerEmail = String(item.user_email || "").trim();
    const currentEmail = String(currentSession?.user?.email || "").trim();
    const isOwner = ownerEmail.toLowerCase() === currentEmail.toLowerCase();

    if (editingRecommendationId === item.id && isOwner) {
      return `
        <article class="recommendation-item recommendation-edit" data-id="${escapeHtml(item.id)}">
          <div class="score-ring" title="Puntuación">${score}</div>
          <form class="inline-edit-form" data-id="${escapeHtml(item.id)}">
            <label>Título
              <input name="edit-title" type="text" maxlength="120" value="${escapeHtml(item.titulo || "")}" required>
            </label>
            <label>Puntuación
              <select name="edit-score" required>
                ${[10,9,8,7,6,5,4,3,2,1].map((value) =>
                  `<option value="${value}" ${value === score ? "selected" : ""}>${value}</option>`
                ).join("")}
              </select>
            </label>
            <label>Reseña
              <textarea name="edit-reason" maxlength="1000" rows="3" required>${escapeHtml(item.motivo || "")}</textarea>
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
        <button class="icon-button edit-recommendation" type="button" data-id="${escapeHtml(item.id)}" aria-label="Editar recomendación">Editar</button>
        <button class="icon-button delete-recommendation" type="button" data-id="${escapeHtml(item.id)}" aria-label="Eliminar recomendación">Eliminar</button>
      </div>` : "";

    const author = ownerEmail || "Comunidad";
    return `
      <article class="recommendation-item" data-id="${escapeHtml(item.id)}">
        <div class="score-ring" title="${score} de 10">${score}</div>
        <div>
          <h4>${escapeHtml(item.titulo || "Sin título")}</h4>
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
  const editButton = event.target.closest(".edit-recommendation");
  const deleteButton = event.target.closest(".delete-recommendation");
  const cancelButton = event.target.closest(".cancel-edit");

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
    if (!item) return;

    const currentEmail = String(currentSession?.user?.email || "").trim().toLowerCase();
    if (String(item.user_email || "").trim().toLowerCase() !== currentEmail) {
      alert("Solo podés eliminar tus propias recomendaciones.");
      return;
    }

    if (!confirm(`¿Querés eliminar "${item.titulo}"?`)) return;

    deleteButton.disabled = true;
    const { error } = await supabaseClient
      .from("recomendacione")
      .delete()
      .eq("id", itemId)
      .eq("user_email", currentSession.user.email);

    if (error) {
      alert(error.message || "No pudimos eliminar la recomendación.");
      deleteButton.disabled = false;
      return;
    }

    await loadRecommendations();
  }
});

recommendationList.addEventListener("submit", async (event) => {
  const form = event.target.closest(".inline-edit-form");
  if (!form) return;
  event.preventDefault();

  const itemId = form.dataset.id;
  const item = recommendations.find((recommendation) => String(recommendation.id) === String(itemId));
  if (!item) return;

  const currentEmail = String(currentSession?.user?.email || "").trim().toLowerCase();
  if (String(item.user_email || "").trim().toLowerCase() !== currentEmail) {
    alert("Solo podés editar tus propias recomendaciones.");
    return;
  }

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;

  const { error } = await supabaseClient
    .from("recomendacione")
    .update({
      titulo: form.elements["edit-title"].value.trim(),
      puntuacion: Number(form.elements["edit-score"].value),
      motivo: form.elements["edit-reason"].value.trim()
    })
    .eq("id", itemId)
    .eq("user_email", currentSession.user.email);

  if (error) {
    alert(error.message || "No pudimos guardar los cambios.");
    submitButton.disabled = false;
    return;
  }

  editingRecommendationId = null;
  await loadRecommendations();
});

recommendationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = document.getElementById("recommendation-submit");
  submitButton.disabled = true;
  recommendationMessage.textContent = "Publicando…";

  try {
    const { data: sessionData } = await supabaseClient.auth.getSession();
    const session = sessionData.session;
    if (!session) throw new Error("Necesitás iniciar sesión para publicar.");

    const recommendation = {
      titulo: document.getElementById("title").value.trim(),
      puntuacion: Number(document.getElementById("score").value),
      motivo: document.getElementById("reason").value.trim(),
      user_email: session.user.email
    };

    const { error } = await supabaseClient
      .from("recomendacione")
      .insert([recommendation]);

    if (error) throw error;

    recommendationForm.reset();
    recommendationMessage.className = "form-message success";
    recommendationMessage.textContent = "¡Recomendación publicada!";
    await loadRecommendations();
  } catch (error) {
    recommendationMessage.className = "form-message";
    recommendationMessage.textContent = error.message || "No pudimos publicar la recomendación.";
  } finally {
    submitButton.disabled = false;
  }
});
