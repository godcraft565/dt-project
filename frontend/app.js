// Shared helpers for every page: DOM building, session, API calls, and nav.
// Session storage is a demo. Firebase Authentication replaces it later.

const TOKEN_KEY = "pawmatch_token";
const USER_KEY = "pawmatch_user";
const PET_SYMBOLS = { dog: "🐶", cat: "🐱", rabbit: "🐰" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function petVisual(pet, extraClass) {
  const className = "pet-photo " + (extraClass || "");
  if (pet.photo_url) {
    const img = el("img", className.trim());
    img.src = pet.photo_url;
    img.alt = "Photo of " + pet.name;
    img.loading = "lazy";
    img.decoding = "async";
    return img;
  }
  const placeholder = el("div", className + " pet-photo-placeholder pet-" + (pet.species || "other"), "");
  const icon = el("span", null, PET_SYMBOLS[pet.species] || "🐾");
  placeholder.appendChild(icon);
  placeholder.setAttribute("role", "img");
  placeholder.setAttribute("aria-label", "Illustration for " + pet.name);
  return placeholder;
}

function getSession() {
  return {
    token: localStorage.getItem(TOKEN_KEY),
    user: JSON.parse(localStorage.getItem(USER_KEY) || "null"),
  };
}

function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  const session = getSession();
  if (session.token) headers.Authorization = "Bearer " + session.token;

  const response = await fetch(path, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  let data = null;
  try { data = await response.json(); } catch (_) { /* empty body */ }

  if (!response.ok) {
    let message = "Something went wrong (" + response.status + "). Please try again.";
    if (data && typeof data.detail === "string") {
      message = data.detail;
    } else if (data && Array.isArray(data.detail)) {
      const fields = data.detail.map((d) => String(d.loc.slice(-1)[0])).join(", ");
      message = "Please check these fields: " + fields + ".";
    }
    if (response.status === 401) clearSession();
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

// Swap "Sign in" for "Sign out" in the header when someone is signed in.
document.addEventListener("DOMContentLoaded", () => {
  const session = getSession();
  if (!session.user) return;
  document.querySelectorAll('a[href="login.html"]').forEach((link) => {
    link.textContent = "Sign out";
    link.href = "#";
    link.addEventListener("click", async (event) => {
      event.preventDefault();
      try { await api("/api/auth/logout", { method: "POST" }); } catch (_) { /* ignore */ }
      clearSession();
      location.href = "index.html";
    });
  });
});