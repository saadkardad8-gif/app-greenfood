// public/auth.js
// Met à jour la zone de connexion de l'en-tête (#zone-auth) sur toutes les pages.
function echapperHtml(texte) {
  const div = document.createElement("div");
  div.textContent = texte;
  return div.innerHTML;
}

async function initialiserZoneAuth() {
  const zone = document.getElementById("zone-auth");
  if (!zone) return null;

  try {
    const reponse = await fetch("/api/moi");
    const { utilisateur } = await reponse.json();

    if (utilisateur) {
      zone.innerHTML = `
        <span class="salutation">Bonjour, <span class="nom-utilisateur">${echapperHtml(utilisateur.nom)}</span></span>
        <a href="compte.html" class="lien-auth">Mon compte</a>
        <button type="button" id="bouton-deconnexion" class="bouton-texte">Déconnexion</button>
      `;
      const boutonDeco = document.getElementById("bouton-deconnexion");
      boutonDeco.addEventListener("click", async () => {
        try {
          await fetch("/api/deconnexion", { method: "POST" });
        } finally {
          window.location.href = "index.html";
        }
      });
    } else {
      zone.innerHTML = `
        <a href="connexion.html" class="lien-auth">Connexion</a>
        <a href="inscription.html" class="lien-auth plein">Inscription</a>
      `;
    }
    return utilisateur;
  } catch (err) {
    console.error("Impossible de vérifier la connexion :", err);
    return null;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const utilisateur = await initialiserZoneAuth();
  // Permet aux scripts propres à chaque page de réagir sans refaire la requête /api/moi.
  document.dispatchEvent(new CustomEvent("greenfood:auth-pret", { detail: { utilisateur } }));
});
