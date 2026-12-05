// public/produit.js — logique de la fiche produit (détail, avis, suggestions).
// Nécessite outils.js (echapperHtml, formatPrix).
const params = new URLSearchParams(window.location.search);
// Identifiant strictement numérique : toute autre valeur (« 1e3 », « abc »…) est ignorée.
const idBrut = params.get("id");
const produitId = idBrut && /^\d{1,6}$/.test(idBrut) ? Number(idBrut) : 0;

const noms = { bols: "Bols", salades: "Salades", soupes: "Soupes", wraps: "Wraps", boissons: "Boissons" };

let utilisateurActuel = null;
let noteChoisie = 0;

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function etoilesTexte(moyenne) {
  const pleines = Math.min(5, Math.max(0, Math.round(Number(moyenne) || 0)));
  return "★".repeat(pleines) + "☆".repeat(5 - pleines);
}

async function chargerProduit() {
  const conteneur = document.getElementById("detail-produit");
  if (!produitId) {
    conteneur.innerHTML = '<p class="chargement">Produit introuvable.</p>';
    return;
  }
  try {
    const reponse = await fetch(`/api/produits/${produitId}`);
    if (!reponse.ok) throw new Error("introuvable");
    const produit = await reponse.json();
    afficherProduit(produit);
    chargerAvis();
    chargerSuggestions();
  } catch (err) {
    conteneur.innerHTML = '<p class="chargement">Ce plat n’existe pas ou n’est plus au menu. <a href="index.html">Retour au menu</a></p>';
  }
}

function afficherProduit(p) {
  document.title = `${p.nom} — GreenFood`;
  const lienCat = document.getElementById("fil-ariane-cat");
  lienCat.textContent = noms[p.categorie] || p.categorie;
  lienCat.href = `index.html`;
  document.getElementById("fil-ariane-nom").textContent = p.nom;

  document.getElementById("detail-produit").innerHTML = `
    <div class="vignette-produit" aria-hidden="true">${echapperHtml(p.emoji)}</div>
    <div class="infos-produit">
      ${p.saison ? '<span class="badge-saison">De saison</span>' : ""}
      <h1>${echapperHtml(p.nom)}</h1>
      <p class="note-resume">
        <span class="etoiles">${etoilesTexte(p.moyenneAvis)}</span>
        <span>${p.nombreAvis > 0 ? `${echapperHtml(p.moyenneAvis)}/5 · ${echapperHtml(p.nombreAvis)} avis` : "Soyez le premier à donner votre avis"}</span>
      </p>
      <p class="desc-longue">${echapperHtml(p.desc)}</p>
      <div class="ligne-achat">
        <span class="prix">${formatPrix(p.prix)}</span>
        <button id="bouton-ajouter-detail" class="bouton-principal">Ajouter au panier</button>
      </div>
    </div>
  `;

  document.getElementById("bouton-ajouter-detail").addEventListener("click", () => {
    window.Panier.ajouter({ id: p.id, nom: p.nom, prix: p.prix });
  });
}

async function chargerProduitSilencieux() {
  try {
    const reponse = await fetch(`/api/produits/${produitId}`);
    if (reponse.ok) afficherProduit(await reponse.json());
  } catch (err) {
    // On laisse l'affichage existant si la mise à jour échoue.
  }
}

async function chargerAvis() {
  const zoneAvis = document.getElementById("zone-avis");
  try {
    const reponse = await fetch(`/api/produits/${produitId}/avis`);
    const { avis } = await reponse.json();
    zoneAvis.innerHTML = avis.length
      ? `<ul class="liste-avis">${avis
          .map(
            (a) => `
          <li class="avis-item">
            <div class="avis-entete">
              <span class="avis-auteur">${echapperHtml(a.nomUtilisateur)}</span>
              <span class="avis-date">${echapperHtml(formatDate(a.date))}</span>
            </div>
            <div class="etoiles">${etoilesTexte(a.note)}</div>
            ${a.commentaire ? `<p class="avis-commentaire">${echapperHtml(a.commentaire)}</p>` : ""}
          </li>`
          )
          .join("")}</ul>`
      : '<p class="aucun-avis">Aucun avis pour le moment. Soyez le premier à en laisser un !</p>';
  } catch (err) {
    zoneAvis.innerHTML = '<p class="aucun-avis">Impossible de charger les avis.</p>';
  }
}

async function chargerSuggestions() {
  const zone = document.getElementById("zone-suggestions");
  const section = document.getElementById("section-suggestions");
  try {
    const reponse = await fetch(`/api/produits/${produitId}/suggestions`);
    const suggestions = await reponse.json();
    if (suggestions.length === 0) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    zone.innerHTML = suggestions
      .map(
        (p) => `
        <article class="carte">
          <a class="carte-lien" href="produit.html?id=${encodeURIComponent(p.id)}">
            <span class="emoji" aria-hidden="true">${echapperHtml(p.emoji)}</span>
            <h3>${echapperHtml(p.nom)}</h3>
            <p class="desc">${echapperHtml(p.desc)}</p>
          </a>
          <div class="carte-pied">
            <span class="prix">${formatPrix(p.prix)}</span>
          </div>
        </article>`
      )
      .join("");
  } catch (err) {
    section.hidden = true;
  }
}

function construireFormulaireAvis() {
  const zoneForm = document.getElementById("zone-formulaire-avis");
  if (!utilisateurActuel) {
    zoneForm.innerHTML = `
      <div class="invite-connexion">
        <a href="connexion.html">Connectez-vous</a> pour laisser un avis sur ce plat.
      </div>`;
    return;
  }

  zoneForm.innerHTML = `
    <form id="form-avis" class="formulaire-avis" novalidate>
      <p class="consigne">Votre note</p>
      <div class="selecteur-etoiles" id="selecteur-etoiles">
        ${[1, 2, 3, 4, 5]
          .map((n) => `<button type="button" data-note="${n}" aria-label="${n} étoile${n > 1 ? "s" : ""}">★</button>`)
          .join("")}
      </div>
      <div class="champ">
        <label for="commentaire-avis">Votre commentaire (optionnel)</label>
        <textarea id="commentaire-avis" maxlength="500" placeholder="Qu’avez-vous pensé de ce plat ?"></textarea>
      </div>
      <p id="erreur-avis" class="erreur-form" role="alert"></p>
      <button type="submit" class="bouton-principal">Publier mon avis</button>
    </form>
  `;

  const boutonsEtoiles = Array.from(document.querySelectorAll("#selecteur-etoiles button"));
  boutonsEtoiles.forEach((bouton) => {
    bouton.addEventListener("click", () => {
      noteChoisie = Number(bouton.dataset.note);
      boutonsEtoiles.forEach((b) =>
        b.classList.toggle("pleine", Number(b.dataset.note) <= noteChoisie)
      );
    });
  });

  document.getElementById("form-avis").addEventListener("submit", async (e) => {
    e.preventDefault();
    const erreur = document.getElementById("erreur-avis");
    erreur.classList.remove("visible");

    if (noteChoisie < 1) {
      erreur.textContent = "Merci de choisir une note avant d’envoyer votre avis.";
      erreur.classList.add("visible");
      return;
    }

    const commentaire = document.getElementById("commentaire-avis").value.trim();
    const boutonEnvoi = document.querySelector("#form-avis button[type=submit]");
    boutonEnvoi.disabled = true;

    try {
      const reponse = await fetch(`/api/produits/${produitId}/avis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteChoisie, commentaire }),
      });
      const data = await reponse.json();
      if (!reponse.ok) throw new Error(data.erreur || "Erreur lors de l’envoi de l’avis.");

      noteChoisie = 0;
      document.getElementById("commentaire-avis").value = "";
      boutonsEtoiles.forEach((b) => b.classList.remove("pleine"));
      await Promise.all([chargerAvis(), chargerProduitSilencieux()]);
    } catch (err) {
      erreur.textContent = err.message;
      erreur.classList.add("visible");
    } finally {
      boutonEnvoi.disabled = false;
    }
  });
}

document.addEventListener("greenfood:auth-pret", (e) => {
  utilisateurActuel = e.detail.utilisateur;
  construireFormulaireAvis();
});

chargerProduit();
