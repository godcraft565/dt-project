// Register and sign in. Adopters go to their profile; shelters wait for Part C.
const fieldValue = (id) => document.getElementById(id).value;

document.addEventListener("DOMContentLoaded", () => {
  const status = document.getElementById("auth-status");
  const preset = new URLSearchParams(location.search).get("role") || "adopter";
  document.querySelectorAll('input[name="role"]').forEach((radio) => {
    radio.checked = radio.value === preset;
  });

  const show = (message, isError = false) => {
    status.className = "status" + (isError ? " error" : "");
    status.textContent = message;
  };

  const finish = (data) => {
    saveSession(data.token, data.user);
    if (data.user.role === "adopter") {
      location.href = "profile.html";
    } else {
      location.href = "shelter.html";
    }
  };

  document.getElementById("register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    show("Creating your account…");
    const role = document.querySelector('input[name="role"]:checked').value;
    try {
      finish(await api("/api/auth/register", {
        method: "POST",
        body: {
          name: fieldValue("reg-name").trim(),
          email: fieldValue("reg-email").trim(),
          password: fieldValue("reg-password"),
          role,
        },
      }));
    } catch (error) {
      show(error.message, true);
    }
  });

  document.getElementById("signin-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    show("Signing in…");
    try {
      finish(await api("/api/auth/login", {
        method: "POST",
        body: { email: fieldValue("login-email").trim(), password: fieldValue("login-password") },
      }));
    } catch (error) {
      show(error.message, true);
    }
  });
});
