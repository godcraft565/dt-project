// Pet details plus the explainable lifestyle match for signed-in adopters.
const TEXT = {
  house_or_yard: "House or yard needed", any: "Any home",
  none: "No experience needed", some: "Some experience helpful",
  low: "Low", medium: "Moderate", high: "High",
};

function factRows(pet) {
  return [
    ["Breed", pet.breed || "Mixed breed / not listed"],
    ["Age", String(pet.age_years) + " years"],
    ["Health and care needs", pet.special_needs || "No special needs reported"],
    ["Care and exercise", "about " + pet.hours_needed_per_day + " hours a day"],
    ["Housing", TEXT[pet.housing_needs]],
    ["Activity level", TEXT[pet.activity_level]],
    ["Typical care cost", TEXT[pet.care_cost_level]],
    ["Experience", TEXT[pet.experience_needed]],
    ["Temperament", pet.temperament],
  ];
}

function renderMatch(match) {
  const body = document.getElementById("match-body");
  body.replaceChildren();
  const score = el("p", "score", `${match.score} / 100 · ${match.label}`);
  const bar = el("progress");
  bar.max = 100;
  bar.value = match.score;
  body.append(score, bar);

  if (match.reasons.length) {
    body.appendChild(el("h3", null, "Why it may suit you"));
    const ul = el("ul");
    match.reasons.forEach((text) => ul.appendChild(el("li", null, text)));
    body.appendChild(ul);
  }
  if (match.concerns.length) {
    body.appendChild(el("h3", null, "Things to consider"));
    const ul = el("ul");
    match.concerns.forEach((text) => ul.appendChild(el("li", null, text)));
    body.appendChild(ul);
  }
  body.appendChild(el("p", "disclaimer", match.disclaimer));
}

function renderMatchMessage(message, linkHref, linkText) {
  const body = document.getElementById("match-body");
  body.replaceChildren(el("p", null, message));
  if (linkHref) {
    const p = el("p");
    const link = el("a", null, linkText);
    link.href = linkHref;
    p.appendChild(link);
    body.appendChild(p);
  }
}

async function loadMatch(petId) {
  const { user } = getSession();
  if (!user) {
    renderMatchMessage("Sign in as an adopter to see how this pet fits your lifestyle.", "login.html?role=adopter", "Sign in or register");
    return;
  }
  if (user.role !== "adopter") {
    renderMatchMessage("Matches are shown to adopter accounts.");
    return;
  }
  try {
    renderMatch(await api(`/api/pets/${encodeURIComponent(petId)}/match`));
  } catch (error) {
    if (error.status === 404 && error.message.includes("profile")) {
      renderMatchMessage("Tell us about your lifestyle to see your match.", "profile.html", "Complete your profile");
    } else {
      renderMatchMessage(error.message);
    }
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const status = document.getElementById("status");
  const petId = new URLSearchParams(location.search).get("id");
  if (!petId) {
    status.className = "status error";
    status.textContent = "No pet selected. Go back to browse pets.";
    return;
  }
  try {
    const pet = await api(`/api/pets/${encodeURIComponent(petId)}`);
    document.title = `${pet.name} | PawMatch`;
    document.getElementById("pet-name").textContent = pet.name;
    document.getElementById("pet-summary").textContent = `${pet.species} · ${pet.age_years} years · ${pet.size} · ${pet.status}`;
    document.getElementById("pet-desc").textContent = pet.description;
    document.getElementById("pet-summary").after(petVisual(pet, "pet-detail-photo"));
    const care = document.getElementById("care");
    factRows(pet).forEach(([label, value]) => {
      care.append(el("dt", null, label), el("dd", null, value));
    });
    status.textContent = "";
    document.getElementById("pet").hidden = false;
    loadMatch(pet.id);
  } catch (error) {
    status.className = "status error";
    status.textContent = error.status === 404 ? "We couldn't find that pet." : "We couldn't load this pet. Please try again.";
  }
});

// Application form: adopters only, and only for shelter-listed pets.
document.addEventListener("DOMContentLoaded", () => {
  const { user } = getSession();
  if (!user || user.role !== "adopter") return;
  document.getElementById("apply-box").hidden = false;
  const form = document.getElementById("apply-form");
  const status = document.getElementById("apply-status");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const petId = new URLSearchParams(location.search).get("id");
    const message = document.getElementById("apply-message").value.trim();
    status.className = "status";
    status.textContent = "Submitting…";
    try {
      await api("/api/applications", { method: "POST", body: { pet_id: petId, message } });
      status.className = "status success";
      status.textContent = "Application submitted. Track its status under My applications on your profile page.";
      form.querySelector("button").disabled = true;
    } catch (error) {
      status.className = "status error";
      status.textContent = error.message;
    }
  });
});
