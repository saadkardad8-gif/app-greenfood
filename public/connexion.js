// public/connexion.js — formulaire de connexion (script externe : la CSP interdit les scripts inline).
const formulaire = document.getElementById("form-connexion");
const erreur = document.getElementById("erreur");

formulaire.addEventListener("submit", async (e) => {
  e.preventDefault();
  erreur.classList.remove("visible");

  const boutonEnvoi = formulaire.querySelector("button[type=submit]");
  boutonEnvoi.disabled = true;

  const email = document.getElementById("email").value.trim();
  const motDePasse = document.getElementById("motDePasse").value;

  try {
    const reponse = await fetch("/api/connexion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, motDePasse }),
    });
    const data = await reponse.json();
    if (!reponse.ok) throw new Error(data.erreur || "Connexion impossible.");
    window.location.href = "index.html";
  } catch (err) {
    erreur.textContent = err.message;
    erreur.classList.add("visible");
    boutonEnvoi.disabled = false;
  }
});
