// Browse and filter pets. Filters are sent to the API as query parameters.
const FILTERS = [["species", "f-species"], ["size", "f-size"], ["activity_level", "f-activity"], ["status", "f-status"]];

function petCard(pet) {
  const item = el("li", "card pet-card");
  item.appendChild(petVisual(pet, "pet-card-photo"));

  const body = el("div", "pet-card-body");
  const heading = el("h3");
  const link = el("a", null, pet.name);
  link.href = "pet.html?id=" + encodeURIComponent(pet.id);
  heading.appendChild(link);
  body.appendChild(heading);
  body.appendChild(el("p", "pet-meta", pet.species + " · " + (pet.breed || "Mixed breed / not listed") + " · " + pet.age_years + " years · " + pet.size));
  body.appendChild(el("p", "pet-description", pet.description));
  if (pet.special_needs) body.appendChild(el("p", "pet-care-note", "Health and care needs: " + pet.special_needs));

  const tags = el("div", "pet-tags");
  tags.appendChild(el("span", "tag", "Activity: " + pet.activity_level));
  tags.appendChild(el("span", "tag " + pet.status, pet.status));
  body.appendChild(tags);
  item.appendChild(body);
  return item;
}

async function loadPets() {
  const status = document.getElementById("status");
  const list = document.getElementById("pet-list");
  const params = new URLSearchParams();
  FILTERS.forEach(([key, id]) => {
    const value = document.getElementById(id).value;
    if (value) params.set(key, value);
  });

  status.className = "status";
  status.textContent = "Loading pets…";
  list.replaceChildren();

  try {
    const pets = await api("/api/pets?" + params);
    if (pets.length === 0) {
      status.textContent = "No pets match these filters. Try widening your choices.";
      return;
    }
    status.textContent = pets.length + " pet" + (pets.length === 1 ? "" : "s") + " found.";
    pets.forEach((pet) => list.appendChild(petCard(pet)));
  } catch (error) {
    status.className = "status error";
    status.textContent = "We couldn't load pets right now. Please try again.";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("filter-form").addEventListener("change", loadPets);
  loadPets();
});