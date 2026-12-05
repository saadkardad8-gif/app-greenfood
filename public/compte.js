// public/compte.js — page « Mon compte » (script externe : la CSP interdit les scripts inline).
const formatDateHeure = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const formatDateSimple = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function initiale(nom) {
  return (nom || "?").trim().charAt(0).toUpperCase();
}

async function chargerCompte(utilisateur) {
  const contenu = document.getElementById("contenu-compte");

  if (!utilisateur) {
    window.location.href = "connexion.html";
    return;
  }

  let commandes = [];
  try {
    const reponse = await fetch("/api/mes-commandes");
    if (reponse.ok) commandes = await reponse.json();
  } catch (err) {
    console.error(err);
  }

  // Toutes les valeurs venant du serveur sont échappées : le nom est saisi par
  // l'utilisateur à l'inscription, il ne doit jamais être interprété comme du HTML.
  const blocCommandes = commandes.length
    ? `<ul class="liste-commandes">
        ${commandes
          .map(
            (c) => `
          <li class="commande-item">
            <div class="commande-entete">
              <span class="commande-numero">Commande n° ${echapperHtml(c.numero)}</span>
              <span class="commande-date">${echapperHtml(formatDateHeure(c.date))}</span>
            </div>
            <p class="commande-articles">${c.articles
              .map((a) => `${echapperHtml(a.quantite)} × ${echapperHtml(a.nom)}`)
              .join(" · ")}</p>
            <p class="commande-total">${echapperHtml(formatPrix(c.total))}</p>
          </li>`
          )
          .join("")}
      </ul>`
    : `<div class="aucune-commande">
        <p>Vous n’avez encore passé aucune commande.</p>
        <p><a href="index.html">Découvrir le menu →</a></p>
      </div>`;

  contenu.innerHTML = `
    <aside class="carte-profil">
      <div class="avatar-initiale">${echapperHtml(initiale(utilisateur.nom))}</div>
      <h2>${echapperHtml(utilisateur.nom)}</h2>
      <p class="email-profil">${echapperHtml(utilisateur.email)}</p>
      <p class="depuis">Membre depuis le ${echapperHtml(formatDateSimple(utilisateur.dateCreation))}</p>
    </aside>
    <section class="section-commandes">
      <h2>Mes commandes</h2>
      ${blocCommandes}
    </section>
  `;
}

document.addEventListener("greenfood:auth-pret", (e) => chargerCompte(e.detail.utilisateur));
