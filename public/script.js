// public/script.js — logique propre à la page d’accueil (grille + filtres).
// Nécessite outils.js (echapperHtml, formatPrix).
const grille = document.getElementById("grille-produits");
const filtres = document.querySelectorAll(".filtre");

let catalogue = [];

async function chargerProduits(cat = "tous") {
  grille.innerHTML = '<p class="chargement">Chargement du menu…</p>';
  try {
    const reponse = await fetch(`/api/produits?cat=${encodeURIComponent(cat)}`);
    if (!reponse.ok) throw new Error("Réponse serveur invalide");
    catalogue = await reponse.json();
    afficherProduits(catalogue);
  } catch (err) {
    grille.innerHTML =
      '<p class="chargement">Impossible de charger le menu pour le moment. Réessayez dans un instant.</p>';
    console.error(err);
  }
}

function afficherProduits(produits) {
  if (produits.length === 0) {
    grille.innerHTML = '<p class="chargement">Aucun plat dans cette catégorie pour le moment.</p>';
    return;
  }
  grille.innerHTML = produits
    .map(
      (p) => `
      <article class="carte">
        <a class="carte-lien" href="produit.html?id=${encodeURIComponent(p.id)}">
          <span class="emoji" aria-hidden="true">${echapperHtml(p.emoji)}</span>
          ${p.saison ? '<span class="badge-saison">De saison</span>' : ""}
          <h3>${echapperHtml(p.nom)}</h3>
          <p class="desc">${echapperHtml(p.desc)}</p>
        </a>
        <div class="carte-pied">
          <span class="prix">${formatPrix(p.prix)}</span>
          <button class="ajouter" data-id="${echapperHtml(p.id)}">Ajouter</button>
        </div>
      </article>`
    )
    .join("");
}

grille.addEventListener("click", (e) => {
  const bouton = e.target.closest(".ajouter");
  if (!bouton) return;
  const id = Number(bouton.dataset.id);
  const produit = catalogue.find((p) => p.id === id);
  if (produit) window.Panier.ajouter(produit);
});

filtres.forEach((bouton) => {
  bouton.addEventListener("click", () => {
    filtres.forEach((b) => b.classList.remove("actif"));
    bouton.classList.add("actif");
    chargerProduits(bouton.dataset.cat);
  });
});

chargerProduits();
