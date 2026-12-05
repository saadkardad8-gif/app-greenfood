// public/inscription.js — formulaire d'inscription (script externe : la CSP interdit les scripts inline).
const formulaire = document.getElementById("form-inscription");
const erreur = document.getElementById("erreur");

formulaire.addEventListener("submit", async (e) => {
  e.preventDefault();
  erreur.classList.remove("visible");

  const boutonEnvoi = formulaire.querySelector("button[type=submit]");
  boutonEnvoi.disabled = true;

  const nom = document.getElementById("nom").value.trim();
  const email = document.getElementById("email").value.trim();
  const motDePasse = document.getElementById("motDePasse").value;

  try {
    const reponse = await fetch("/api/inscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nom, email, motDePasse }),
    });
    const data = await reponse.json();
    if (!reponse.ok) throw new Error(data.erreur || "Inscription impossible.");
    window.location.href = "index.html";
  } catch (err) {
    erreur.textContent = err.message;
    erreur.classList.add("visible");
    boutonEnvoi.disabled = false;
  }
});
