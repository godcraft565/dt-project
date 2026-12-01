// Adopter questionnaire: loads the saved profile, tracks progress, and saves changes.
const REQUIRED_IDS = ["home-type", "hours-per-day", "budget-level", "experience", "preferred-species", "activity-preference"];
const sizeBoxes = () => [...document.querySelectorAll('input[name="size"]')];
const checkedSizes = () => sizeBoxes().filter((box) => box.checked).map((box) => box.value);

function fillForm(profile) {
  document.getElementById("home-type").value = profile.home_type;
  document.getElementById("outdoor").checked = profile.outdoor_access;
  document.getElementById("hours-per-day").value = profile.hours_per_day;
  document.getElementById("budget-level").value = profile.budget_level;
  document.getElementById("experience").value = profile.experience;
  document.getElementById("preferred-species").value = profile.preferred_species;
  document.getElementById("activity-preference").value = profile.activity_preference;
  sizeBoxes().forEach((box) => { box.checked = profile.preferred_sizes.includes(box.value); });
}

function updateProgress() {
  const answered = REQUIRED_IDS.filter((id) => document.getElementById(id).value !== "").length;
  document.getElementById("progress").value = answered;
  document.getElementById("progress-text").textContent = `${answered} of 6 required answers`;
}

document.addEventListener("DOMContentLoaded", async () => {
  const { user } = getSession();
  const guard = document.getElementById("guard");
  const form = document.getElementById("profile-form");
  const status = document.getElementById("form-status");

  if (!user) {
    location.href = "login.html?role=adopter";
    return;
  }
  if (user.role !== "adopter") {
    guard.textContent = "This profile is for adopter accounts. Shelter tools arrive in Part C.";
    form.hidden = true;
    return;
  }

  REQUIRED_IDS.forEach((id) => document.getElementById(id).addEventListener("change", updateProgress));
  document.getElementById("hours-per-day").addEventListener("input", updateProgress);

  try {
    const saved = await api("/api/profile");
    if (saved) {
      fillForm(saved);
      status.textContent = "Loaded your saved profile.";
    } else {
      status.textContent = "Answer the questions below and save to see your matches.";
    }
  } catch (error) {
    guard.textContent = error.message;
  }
  updateProgress();
  loadMyApplications();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.className = "status";
    status.textContent = "Saving…";
    const body = {
      home_type: document.getElementById("home-type").value,
      outdoor_access: document.getElementById("outdoor").checked,
      hours_per_day: Number(document.getElementById("hours-per-day").value),
      budget_level: document.getElementById("budget-level").value,
      experience: document.getElementById("experience").value,
      preferred_species: document.getElementById("preferred-species").value,
      preferred_sizes: checkedSizes(),
      activity_preference: document.getElementById("activity-preference").value,
    };
    try {
      await api("/api/profile", { method: "PUT", body });
      status.className = "status success";
      status.textContent = "Profile saved. Browse pets to see your matches.";
    } catch (error) {
      status.className = "status error";
      status.textContent = error.message;
    }
  });
});

// Adopters see the current status of their own applications.
const APPLICATION_STATUS_TEXT = {
  submitted: "Submitted", reviewing: "Being reviewed", contact_requested: "The shelter has asked to contact you", closed: "Closed",
};

async function loadMyApplications() {
  document.getElementById("my-apps").hidden = false;
  const list = document.getElementById("apps-list");
  try {
    const apps = await api("/api/applications");
    list.replaceChildren();
    if (apps.length === 0) {
      list.appendChild(el("p", "note", "You haven't submitted any applications yet."));
      return;
    }
    apps.forEach((app) => {
      const item = el("li", "card");
      item.appendChild(el("h3", null, app.pet_name));
      item.appendChild(el("p", null, `Status: ${APPLICATION_STATUS_TEXT[app.status]}`));
      item.appendChild(el("p", "note", `Submitted ${new Date(app.created_at).toLocaleDateString()}`));
      list.appendChild(item);
    });
  } catch (error) {
    list.replaceChildren(el("p", "status error", error.message));
  }
}
