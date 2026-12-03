// En local uniquement : charge les variables de .env (DATABASE_URL, etc.).
// Sur Vercel, les variables d'environnement du projet sont déjà fournies.
if (!process.env.VERCEL) {
  require("dotenv").config();
}

const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");

const { identifier, exigerConnexion } = require("./lib/middlewareAuth");
const utilisateurs = require("./lib/utilisateurs");
const commandesStockage = require("./lib/commandes");
const avisStockage = require("./lib/avis");
const { creerJeton, optionsCookie, NOM_COOKIE } = require("./lib/jeton");

const app = express();
const PORT = process.env.PORT || 3000;

const produits = [
  { id: 1, nom: "Bol Buddha quinoa",   categorie: "bols",     prix: 11.5, emoji: "🥗", saison: true,  desc: "Quinoa, pois chiches rôtis, avocat, sauce tahini citron." },
  { id: 2, nom: "Velouté de courge",   categorie: "soupes",   prix: 7.9,  emoji: "🍲", saison: true,  desc: "Courge butternut, lait de coco, graines de courge toastées." },
  { id: 3, nom: "Wrap falafel",        categorie: "wraps",    prix: 9.5,  emoji: "🌯", saison: false, desc: "Falafels maison, crudités croquantes, sauce yaourt-menthe." },
  { id: 4, nom: "Salade kale & figue", categorie: "salades",  prix: 10.9, emoji: "🥬", saison: true,  desc: "Kale massé, figues fraîches, noix, vinaigrette au miel." },
  { id: 5, nom: "Bol poke tofu",       categorie: "bols",     prix: 12.5, emoji: "🍱", saison: false, desc: "Riz vinaigré, tofu mariné, edamame, mangue, sésame noir." },
  { id: 6, nom: "Soupe miso verte",    categorie: "soupes",   prix: 6.9,  emoji: "🍵", saison: false, desc: "Miso blanc, épinards, champignons shiitaké, algues wakamé." },
  { id: 7, nom: "Wrap saumon-avocat",  categorie: "wraps",    prix: 11.9, emoji: "🥑", saison: false, desc: "Saumon fumé, avocat, concombre, fromage frais aux herbes." },
  { id: 8, nom: "Salade de saison",    categorie: "salades",  prix: 9.9,  emoji: "🥗", saison: true,  desc: "Jeunes pousses, fraises, chèvre frais, amandes effilées." },
  { id: 9, nom: "Jus vert détox",      categorie: "boissons", prix: 5.5,  emoji: "🥤", saison: true,  desc: "Pomme, concombre, céleri, gingembre, citron vert pressés à froid." },
  { id: 10, nom: "Smoothie baies",     categorie: "boissons", prix: 5.9,  emoji: "🍓", saison: false, desc: "Myrtilles, framboises, banane, lait d'avoine, graines de chia." },
];

app.use(express.json());
app.use(cookieParser());
app.use(identifier);
app.use(express.static(path.join(__dirname, "public")));

// Petit utilitaire : capture les erreurs d'une route async (requêtes vers la
// base de données incluses) pour renvoyer une erreur 500 propre au lieu de
// faire planter le serveur ou laisser la requête sans réponse.
function route(gestionnaire) {
  return (req, res, next) => {
    Promise.resolve(gestionnaire(req, res, next)).catch((err) => {
      console.error(err);
      res.status(500).json({ erreur: "Erreur serveur." });
    });
  };
}

/* ---------------------------- Produits ---------------------------- */

app.get("/api/produits", (req, res) => {
  const { cat } = req.query;
  const resultat = cat && cat !== "tous"
    ? produits.filter((p) => p.categorie === cat)
    : produits;
  res.json(resultat);
});

app.get("/api/produits/:id", route(async (req, res) => {
  const produit = produits.find((p) => p.id === Number(req.params.id));
  if (!produit) return res.status(404).json({ erreur: "Produit introuvable." });
  const [moyenneAvis, avisListe] = await Promise.all([
    avisStockage.moyenneDuProduit(produit.id),
    avisStockage.avisDuProduit(produit.id),
  ]);
  res.json({
    ...produit,
    moyenneAvis,
    nombreAvis: avisListe.length,
  });
}));

app.get("/api/produits/:id/suggestions", (req, res) => {
  const id = Number(req.params.id);
  const produit = produits.find((p) => p.id === id);
  if (!produit) return res.status(404).json({ erreur: "Produit introuvable." });
  const suggestions = produits
    .filter((p) => p.id !== id && p.categorie === produit.categorie)
    .slice(0, 3);
  res.json(suggestions);
});

/* ------------------------------ Avis ------------------------------- */

app.get("/api/produits/:id/avis", route(async (req, res) => {
  const produitId = Number(req.params.id);
  const [avis, moyenne] = await Promise.all([
    avisStockage.avisDuProduit(produitId),
    avisStockage.moyenneDuProduit(produitId),
  ]);
  res.json({ avis, moyenne });
}));

app.post("/api/produits/:id/avis", exigerConnexion, route(async (req, res) => {
  const produitId = Number(req.params.id);
  const produit = produits.find((p) => p.id === produitId);
  if (!produit) return res.status(404).json({ erreur: "Produit introuvable." });

  const note = Number(req.body.note);
  const commentaire = String(req.body.commentaire || "").trim().slice(0, 500);
  if (!Number.isInteger(note) || note < 1 || note > 5) {
    return res.status(400).json({ erreur: "La note doit être un entier entre 1 et 5." });
  }

  const avis = await avisStockage.enregistrerAvis({
    produitId,
    utilisateurId: req.utilisateur.id,
    nomUtilisateur: req.utilisateur.nom,
    note,
    commentaire,
  });
  res.status(201).json(avis);
}));

/* --------------------------- Commandes ------------------------------ */

app.post("/api/commandes", route(async (req, res) => {
  const { articles } = req.body || {};
  if (!Array.isArray(articles) || articles.length === 0) {
    return res.status(400).json({ erreur: "Le panier est vide." });
  }
  const total = articles.reduce((somme, a) => {
    const produit = produits.find((p) => p.id === a.id);
    return produit ? somme + produit.prix * (a.quantite || 1) : somme;
  }, 0);

  const commande = {
    id: "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    numero: "GF-" + Date.now().toString().slice(-6),
    utilisateurId: req.utilisateur ? req.utilisateur.id : null,
    articles: articles.map((a) => {
      const produit = produits.find((p) => p.id === a.id);
      return {
        id: a.id,
        nom: produit ? produit.nom : "Produit",
        prixUnitaire: produit ? produit.prix : 0,
        quantite: a.quantite || 1,
      };
    }),
    total: Number(total.toFixed(2)),
    date: new Date().toISOString(),
  };
  await commandesStockage.ajouterCommande(commande);

  res.status(201).json({
    numero: commande.numero,
    total: commande.total,
    message: "Commande reçue ! Vos plats arrivent bientôt. 🌱",
  });
}));

app.get("/api/mes-commandes", exigerConnexion, route(async (req, res) => {
  res.json(await commandesStockage.commandesDe(req.utilisateur.id));
}));

/* ---------------------------- Comptes -------------------------------- */

function emailValide(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
}

app.post("/api/inscription", route(async (req, res) => {
  const nom = String(req.body.nom || "").trim();
  const email = String(req.body.email || "").trim();
  const motDePasse = String(req.body.motDePasse || "");

  if (nom.length < 2) {
    return res.status(400).json({ erreur: "Merci d'indiquer votre nom." });
  }
  if (!emailValide(email)) {
    return res.status(400).json({ erreur: "Adresse e-mail invalide." });
  }
  if (motDePasse.length < 8) {
    return res.status(400).json({ erreur: "Le mot de passe doit contenir au moins 8 caractères." });
  }
  if (await utilisateurs.trouverParEmail(email)) {
    return res.status(409).json({ erreur: "Un compte existe déjà avec cet e-mail." });
  }

  const nouvelUtilisateur = await utilisateurs.creerUtilisateur({ nom, email, motDePasse });
  const jeton = creerJeton(nouvelUtilisateur);
  res.cookie(NOM_COOKIE, jeton, optionsCookie());
  res.status(201).json({ utilisateur: utilisateurs.sansMotDePasse(nouvelUtilisateur) });
}));

app.post("/api/connexion", route(async (req, res) => {
  const email = String(req.body.email || "").trim();
  const motDePasse = String(req.body.motDePasse || "");

  const utilisateur = await utilisateurs.trouverParEmail(email);
  if (!utilisateur || !utilisateurs.verifierMotDePasse(utilisateur, motDePasse)) {
    return res.status(401).json({ erreur: "E-mail ou mot de passe incorrect." });
  }

  const jeton = creerJeton(utilisateur);
  res.cookie(NOM_COOKIE, jeton, optionsCookie());
  res.json({ utilisateur: utilisateurs.sansMotDePasse(utilisateur) });
}));

app.post("/api/deconnexion", (req, res) => {
  res.clearCookie(NOM_COOKIE, { path: "/" });
  res.json({ ok: true });
});

app.get("/api/moi", route(async (req, res) => {
  if (!req.utilisateur) return res.json({ utilisateur: null });
  const utilisateur = await utilisateurs.trouverParId(req.utilisateur.id);
  res.json({ utilisateur: utilisateur ? utilisateurs.sansMotDePasse(utilisateur) : null });
}));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(` GreenFood en ligne sur http://localhost:${PORT}`);
  });
}

module.exports = app;
