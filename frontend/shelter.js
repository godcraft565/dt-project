// Shelter dashboard: manage your own listings, photos, and application statuses.
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const FORM_FIELDS = {
  name: "pet-name", species: "pet-species", breed: "pet-breed", age_years: "pet-age", size: "pet-size",
  activity_level: "pet-activity", hours_needed_per_day: "pet-hours", housing_needs: "pet-housing",
  care_cost_level: "pet-cost", experience_needed: "pet-experience", temperament: "pet-temperament", special_needs: "pet-special-needs",
  description: "pet-description", status: "pet-availability",
};
const NUMBER_FIELDS = ["age_years", "hours_needed_per_day"];
const STATUS_TEXT = { submitted: "Submitted", reviewing: "Reviewing", contact_requested: "Contact requested", closed: "Closed" };
let editingId = null;

const fieldValue = (id) => document.getElementById(id).value;

function setMessage(id, text, isError = false) {
  const node = document.getElementById(id);
  node.className = "status" + (isError ? " error" : "");
  node.textContent = text;
}

function readOwnPetBody() {
  const body = {};
  for (const [key, id] of Object.entries(FORM_FIELDS)) {
    const value = fieldValue(id);
    body[key] = NUMBER_FIELDS.includes(key) ? Number(value) : value.trim();
  }
  return body;
}

function setEditMode(pet) {
  editingId = pet ? pet.id : null;
  document.getElementById("form-title").textContent = pet ? `Edit ${pet.name}` : "Add a listing";
  document.getElementById("save-btn").textContent = pet ? "Save changes" : "Add listing";
  document.getElementById("cancel-btn").hidden = !pet;
}

function resetForm() {
  document.getElementById("pet-form").reset();
  setEditMode(null);
}

function startEdit(pet) {
  for (const [key, id] of Object.entries(FORM_FIELDS)) {
    document.getElementById(id).value = pet[key] ?? "";
  }
  setEditMode(pet);
  setMessage("form-message", "Editing. Choose a new photo only if you want to replace the current one.");
  document.getElementById("pet-form").scrollIntoView({ behavior: "smooth" });
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("We couldn't read that photo. Please try another file."));
    reader.readAsDataURL(file);
  });
}

async function uploadPhoto(petId, file) {
  const data_base64 = await readAsBase64(file);
  return api(`/api/shelter/pets/${petId}/photo`, {
    method: "POST",
    body: { filename: file.name.slice(0, 120), content_type: file.type, data_base64 },
  });
}

function listingCard(pet) {
  const item = el("li", "card pet-card");
  item.appendChild(petVisual(pet, "pet-card-photo"));

  const body = el("div", "pet-card-body");
  body.appendChild(el("h3", null, pet.name));
  body.appendChild(el("p", "pet-meta", (pet.breed || "Breed not listed") + " · " + pet.age_years + " years · " + pet.size));
  if (pet.special_needs) body.appendChild(el("p", "pet-care-note", "Health and care needs: " + pet.special_needs));
  const tags = el("div", "pet-tags");
  tags.appendChild(el("span", "tag " + pet.status, pet.status));
  body.appendChild(tags);

  const actions = el("div", "actions");
  const edit = el("button", "button secondary", "Edit");
  edit.type = "button";
  edit.addEventListener("click", () => startEdit(pet));
  const remove = el("button", "button secondary", "Delete");
  remove.type = "button";
  remove.addEventListener("click", () => deletePet(pet));
  actions.append(edit, remove);
  body.appendChild(actions);
  item.appendChild(body);
  return item;
}

async function loadListings() {
  const list = document.getElementById("my-pets");
  setMessage("listings-status", "Loading your listings…");
  try {
    const pets = await api("/api/shelter/pets");
    list.replaceChildren();
    if (pets.length === 0) {
      setMessage("listings-status", "You have no listings yet. Add your first pet below.");
      return;
    }
    setMessage("listings-status", `${pets.length} listing${pets.length === 1 ? "" : "s"}.`);
    pets.forEach((pet) => list.appendChild(listingCard(pet)));
  } catch (error) {
    setMessage("listings-status", error.message, true);
  }
}

async function deletePet(pet) {
  if (!confirm(`Delete ${pet.name}? This cannot be undone.`)) return;
  try {
    await api(`/api/shelter/pets/${pet.id}`, { method: "DELETE" });
    if (editingId === pet.id) resetForm();
    setMessage("listings-status", `${pet.name} was deleted.`);
    loadListings();
  } catch (error) {
    setMessage("listings-status", error.message, true);
  }
}

function applicationCard(app) {
  const item = el("li", "card");
  item.appendChild(el("h3", null, app.pet_name));
  item.appendChild(el("p", null, `From ${app.adopter_name} · ${app.adopter_email}`));
  item.appendChild(el("p", "note", app.message));

  const label = el("label", null, "Status");
  const select = el("select");
  Object.entries(STATUS_TEXT).forEach(([value, text]) => {
    const option = el("option", null, text);
    option.value = value;
    option.selected = value === app.status;
    select.appendChild(option);
  });
  label.appendChild(select);
  item.appendChild(label);

  const save = el("button", "button secondary", "Save status");
  save.type = "button";
  save.addEventListener("click", async () => {
    try {
      await api(`/api/shelter/applications/${app.id}/status`, { method: "PUT", body: { status: select.value } });
      setMessage("apps-status", `Status updated for ${app.adopter_name}.`);
    } catch (error) {
      setMessage("apps-status", error.message, true);
    }
  });
  item.appendChild(save);
  return item;
}

async function loadApplications() {
  const list = document.getElementById("applications");
  try {
    const apps = await api("/api/shelter/applications");
    list.replaceChildren();
    if (apps.length === 0) {
      setMessage("apps-status", "No applications yet.");
      return;
    }
    setMessage("apps-status", `${apps.length} application${apps.length === 1 ? "" : "s"}.`);
    apps.forEach((app) => list.appendChild(applicationCard(app)));
  } catch (error) {
    setMessage("apps-status", error.message, true);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const { user } = getSession();
  if (!user) {
    location.href = "login.html?role=shelter";
    return;
  }
  if (user.role !== "shelter") {
    setMessage("guard", "This dashboard is for shelter accounts. Adopters can browse pets and track applications on their profile.");
    document.getElementById("dashboard").hidden = true;
    return;
  }
  document.getElementById("org-line").textContent = `Signed in as ${user.name}. You can manage only your own listings and applications.`;

  document.getElementById("cancel-btn").addEventListener("click", () => {
    resetForm();
    setMessage("form-message", "");
  });

  document.getElementById("pet-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const file = document.getElementById("pet-photo").files[0];
    if (file && (!PHOTO_TYPES.includes(file.type) || file.size > PHOTO_MAX_BYTES)) {
      setMessage("form-message", "Photos must be a JPEG, PNG, or WebP image of 2 MB or smaller.", true);
      return;
    }
    setMessage("form-message", "Saving…");
    try {
      const body = readOwnPetBody();
      const saved = editingId
        ? await api(`/api/shelter/pets/${editingId}`, { method: "PUT", body })
        : await api("/api/shelter/pets", { method: "POST", body });
      if (file) await uploadPhoto(saved.id, file);
      const wasEditing = Boolean(editingId);
      resetForm();
      setMessage("form-message", wasEditing ? "Listing updated." : "Listing added.");
      loadListings();
    } catch (error) {
      setMessage("form-message", error.message, true);
    }
  });

  loadListings();
  loadApplications();
});
