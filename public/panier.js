// public/panier.js
// Panier partagé entre les pages, persisté en localStorage pour survivre
// à la navigation entre l’accueil et une fiche produit.
// Nécessite outils.js (echapperHtml, formatPrix).
// Le localStorage est modifiable par n’importe quel script ou extension : son
// contenu est donc revalidé au chargement et échappé à l’affichage. Les prix
// affichés ici ne servent qu’à l’information : le serveur recalcule le total.
(function () {
  const CLE_STOCKAGE = "greenfood_panier";

  const QUANTITE_MAX = 20;

  function chargerPanier() {
    try {
      const brut = JSON.parse(localStorage.getItem(CLE_STOCKAGE) || "[]");
      if (!Array.isArray(brut)) return [];
      return brut
        .filter(
          (a) =>
            a &&
            Number.isInteger(a.id) &&
            typeof a.nom === "string" &&
            Number.isFinite(a.prix) &&
            a.prix >= 0 &&
            Number.isInteger(a.quantite) &&
            a.quantite >= 1 &&
            a.quantite <= QUANTITE_MAX
        )
        .slice(0, 20)
        .map((a) => ({ id: a.id, nom: a.nom.slice(0, 80), prix: a.prix, quantite: a.quantite }));
    } catch (err) {
      return [];
    }
  }

  function sauvegarderPanier(valeur) {
    try {
      localStorage.setItem(CLE_STOCKAGE, JSON.stringify(valeur));
    } catch (err) {
      // Stockage indisponible (navigation privée, quota…) : on continue sans persister.
    }
  }

  let panier = chargerPanier();

  function elements() {
    return {
      bouton: document.getElementById("bouton-panier"),
      panneau: document.getElementById("panneau-panier"),
      fermer: document.getElementById("fermer-panier"),
      voile: document.getElementById("voile"),
      liste: document.getElementById("liste-panier"),
      vide: document.getElementById("panier-vide"),
      compteur: document.getElementById("compteur-panier"),
      total: document.getElementById("total-panier"),
      commander: document.getElementById("commander"),
      confirmation: document.getElementById("confirmation"),
    };
  }

  function rafraichir() {
    const el = elements();
    if (!el.liste) return; // Page sans panier latéral.

    const nbArticles = panier.reduce((s, a) => s + a.quantite, 0);
    const total = panier.reduce((s, a) => s + a.prix * a.quantite, 0);

    if (el.compteur) el.compteur.textContent = nbArticles;
    if (el.total) el.total.textContent = formatPrix(total);
    if (el.commander) el.commander.disabled = panier.length === 0;
    if (el.vide) el.vide.style.display = panier.length === 0 ? "block" : "none";
    if (el.confirmation) el.confirmation.textContent = "";

    el.liste.innerHTML = panier
      .map(
        (a) => `
        <li class="panier-article">
          <div>
            <p class="nom">${echapperHtml(a.nom)}</p>
            <p class="sous-prix">${echapperHtml(formatPrix(a.prix))} × ${echapperHtml(a.quantite)}</p>
          </div>
          <div class="quantite">
            <button data-id="${echapperHtml(a.id)}" data-delta="-1" aria-label="Retirer une portion de ${echapperHtml(a.nom)}">−</button>
            <span>${echapperHtml(a.quantite)}</span>
            <button data-id="${echapperHtml(a.id)}" data-delta="1" aria-label="Ajouter une portion de ${echapperHtml(a.nom)}">+</button>
          </div>
        </li>`
      )
      .join("");
  }

  function ajouter(produit) {
    const existant = panier.find((a) => a.id === produit.id);
    if (existant) {
      existant.quantite = Math.min(QUANTITE_MAX, existant.quantite + 1);
    } else {
      panier.push({ id: produit.id, nom: produit.nom, prix: produit.prix, quantite: 1 });
    }
    sauvegarderPanier(panier);
    rafraichir();
    ouvrir();
  }

  function changerQuantite(id, delta) {
    const article = panier.find((a) => a.id === id);
    if (!article) return;
    article.quantite = Math.min(QUANTITE_MAX, article.quantite + delta);
    if (article.quantite <= 0) {
      panier = panier.filter((a) => a.id !== id);
    }
    sauvegarderPanier(panier);
    rafraichir();
  }

  function ouvrir() {
    const el = elements();
    if (!el.panneau) return;
    el.panneau.classList.add("ouvert");
    el.panneau.setAttribute("aria-hidden", "false");
    if (el.voile) el.voile.hidden = false;
  }

  function fermer() {
    const el = elements();
    if (!el.panneau) return;
    el.panneau.classList.remove("ouvert");
    el.panneau.setAttribute("aria-hidden", "true");
    if (el.voile) el.voile.hidden = true;
  }

  async function commander() {
    const el = elements();
    if (!el.commander) return;
    el.commander.disabled = true;
    el.confirmation.textContent = "Envoi de la commande…";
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
      sauvegarderPanier(panier);
      rafraichir();
      el.confirmation.textContent = `✅ ${data.message} (n°\u00a0${data.numero}, ${formatPrix(data.total)})`;
    } catch (err) {
      el.confirmation.textContent = "❌ La commande n’a pas pu être envoyée. Réessayez.";
      el.commander.disabled = panier.length === 0;
      console.error(err);
    }
  }

  function initialiser() {
    const el = elements();
    rafraichir();
    if (el.bouton) el.bouton.addEventListener("click", ouvrir);
    if (el.fermer) el.fermer.addEventListener("click", fermer);
    if (el.voile) el.voile.addEventListener("click", fermer);
    if (el.liste) {
      el.liste.addEventListener("click", (e) => {
        const bouton = e.target.closest("button[data-id]");
        if (!bouton) return;
        changerQuantite(Number(bouton.dataset.id), Number(bouton.dataset.delta));
      });
    }
    if (el.commander) el.commander.addEventListener("click", commander);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") fermer();
    });
  }

  document.addEventListener("DOMContentLoaded", initialiser);

  window.Panier = { ajouter, ouvrir, fermer };
})();
