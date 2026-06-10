

const grille = document.getElementById("grille-produits");
const filtres = document.querySelectorAll(".filtre");
const boutonPanier = document.getElementById("bouton-panier");
const panneauPanier = document.getElementById("panneau-panier");
const fermerPanier = document.getElementById("fermer-panier");
const voile = document.getElementById("voile");
const listePanier = document.getElementById("liste-panier");
const panierVide = document.getElementById("panier-vide");
const compteur = document.getElementById("compteur-panier");
const totalAffiche = document.getElementById("total-panier");
const boutonCommander = document.getElementById("commander");
const confirmation = document.getElementById("confirmation");


let panier = [];
let catalogue = [];


const formatPrix = (n) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

async function chargerProduits(cat = "tous") {
  grille.innerHTML = '<p class="chargement">Chargement du menu…</p>';
  try {
    const reponse = await fetch(`/api/produits?cat=${encodeURIComponent(cat)}`);
    if (!reponse.ok) throw new Error("Réponse serveur invalide");
    catalogue = await reponse.json();
    afficherProduits(catalogue);
  } catch (err) {
    grille.innerHTML =
      '<p class="chargement">Impossible de charger le menu. Vérifiez que le serveur est lancé (node index.js).</p>';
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
        <span class="emoji" aria-hidden="true">${p.emoji}</span>
        ${p.saison ? '<span class="badge-saison">De saison</span>' : ""}
        <h3>${p.nom}</h3>
        <p class="desc">${p.desc}</p>
        <div class="carte-pied">
          <span class="prix">${formatPrix(p.prix)}</span>
          <button class="ajouter" data-id="${p.id}">Ajouter</button>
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
  if (produit) ajouterAuPanier(produit);
});


filtres.forEach((bouton) => {
  bouton.addEventListener("click", () => {
    filtres.forEach((b) => b.classList.remove("actif"));
    bouton.classList.add("actif");
    chargerProduits(bouton.dataset.cat);
  });
});

function ajouterAuPanier(produit) {
  const existant = panier.find((a) => a.id === produit.id);
  if (existant) {
    existant.quantite += 1;
  } else {
    panier.push({ id: produit.id, nom: produit.nom, prix: produit.prix, quantite: 1 });
  }
  rafraichirPanier();
  ouvrirPanier();
}

function changerQuantite(id, delta) {
  const article = panier.find((a) => a.id === id);
  if (!article) return;
  article.quantite += delta;
  if (article.quantite <= 0) {
    panier = panier.filter((a) => a.id !== id);
  }
  rafraichirPanier();
}

function rafraichirPanier() {
  const nbArticles = panier.reduce((s, a) => s + a.quantite, 0);
  const total = panier.reduce((s, a) => s + a.prix * a.quantite, 0);

  compteur.textContent = nbArticles;
  totalAffiche.textContent = formatPrix(total);
  boutonCommander.disabled = panier.length === 0;
  panierVide.style.display = panier.length === 0 ? "block" : "none";
  confirmation.textContent = "";

  listePanier.innerHTML = panier
    .map(
      (a) => `
      <li class="panier-article">
        <div>
          <p class="nom">${a.nom}</p>
          <p class="sous-prix">${formatPrix(a.prix)} × ${a.quantite}</p>
        </div>
        <div class="quantite">
          <button data-id="${a.id}" data-delta="-1" aria-label="Retirer un ${a.nom}">−</button>
          <span>${a.quantite}</span>
          <button data-id="${a.id}" data-delta="1" aria-label="Ajouter un ${a.nom}">+</button>
        </div>
      </li>`
    )
    .join("");
}


listePanier.addEventListener("click", (e) => {
  const bouton = e.target.closest("button[data-id]");
  if (!bouton) return;
  changerQuantite(Number(bouton.dataset.id), Number(bouton.dataset.delta));
});


function ouvrirPanier() {
  panneauPanier.classList.add("ouvert");
  panneauPanier.setAttribute("aria-hidden", "false");
  voile.hidden = false;
}

function fermerLePanier() {
  panneauPanier.classList.remove("ouvert");
  panneauPanier.setAttribute("aria-hidden", "true");
  voile.hidden = true;
}

boutonPanier.addEventListener("click", ouvrirPanier);
fermerPanier.addEventListener("click", fermerLePanier);
voile.addEventListener("click", fermerLePanier);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") fermerLePanier();
});


boutonCommander.addEventListener("click", async () => {
  boutonCommander.disabled = true;
  confirmation.textContent = "Envoi de la commande…";
  try {
    const reponse = await fetch("/api/commandes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articles: panier.map((a) => ({ id: a.id, quantite: a.quantite })),
      }),
    });
    const data = await reponse.json();
    if (!reponse.ok) throw new Error(data.erreur || "Erreur serveur");
    panier = [];
    rafraichirPanier();
    confirmation.textContent = `✅ ${data.message} (n° ${data.numero}, ${formatPrix(data.total)})`;
  } catch (err) {
    confirmation.textContent = "❌ La commande n'a pas pu être envoyée. Réessayez.";
    boutonCommander.disabled = panier.length === 0;
    console.error(err);
  }
});


chargerProduits();