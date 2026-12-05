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
const {
  verifierConfiguration,
  creerJeton,
  optionsCookie,
  optionsEffacement,
  NOM_COOKIE,
  ANCIEN_NOM_COOKIE,
} = require("./lib/jeton");
const {
  genererId,
  genererNumeroCommande,
  nettoyerTexte,
  emailValide,
  enTetesSecurite,
  sansCache,
  verifierOrigine,
} = require("./lib/securite");
const { limiter, parIp, parUtilisateur, parEmail } = require("./lib/limiteur");

const app = express();
const PORT = process.env.PORT || 3000;

const produits = Object.freeze([
  { id: 1, nom: "Bol Buddha quinoa",   categorie: "bols",     prix: 11.5, emoji: "🥗", saison: true,  desc: "Quinoa, pois chiches rôtis, avocat, sauce tahini citron." },
  { id: 2, nom: "Velouté de courge",   categorie: "soupes",   prix: 7.9,  emoji: "🍲", saison: true,  desc: "Courge butternut, lait de coco, graines de courge toastées." },
  { id: 3, nom: "Wrap falafel",        categorie: "wraps",    prix: 9.5,  emoji: "🌯", saison: false, desc: "Falafels maison, crudités croquantes, sauce yaourt-menthe." },
  { id: 4, nom: "Salade kale & figue", categorie: "salades",  prix: 10.9, emoji: "🥬", saison: true,  desc: "Kale massé, figues fraîches, noix, vinaigrette au miel." },
  { id: 5, nom: "Bol poke tofu",       categorie: "bols",     prix: 12.5, emoji: "🍱", saison: false, desc: "Riz vinaigré, tofu mariné, edamame, mangue, sésame noir." },
  { id: 6, nom: "Soupe miso verte",    categorie: "soupes",   prix: 6.9,  emoji: "🍵", saison: false, desc: "Miso blanc, épinards, champignons shiitaké, algues wakamé." },
  { id: 7, nom: "Wrap saumon-avocat",  categorie: "wraps",    prix: 11.9, emoji: "🥑", saison: false, desc: "Saumon fumé, avocat, concombre, fromage frais aux herbes." },
  { id: 8, nom: "Salade de saison",    categorie: "salades",  prix: 9.9,  emoji: "🥗", saison: true,  desc: "Jeunes pousses, fraises, chèvre frais, amandes effilées." },
  { id: 9, nom: "Jus vert détox",      categorie: "boissons", prix: 5.5,  emoji: "🥤", saison: true,  desc: "Pomme, concombre, céleri, gingembre, citron vert pressés à froid." },
  { id: 10, nom: "Smoothie baies",     categorie: "boissons", prix: 5.9,  emoji: "🍓", saison: false, desc: "Myrtilles, framboises, banane, lait d’avoine, graines de chia." },
]);
const produitsParId = new Map(produits.map((p) => [p.id, p]));

/* ----------------------- Réglages de sécurité ------------------------ */

app.disable("x-powered-by");
app.use(enTetesSecurite);

// Fichiers statiques servis AVANT l'identification : inutile de vérifier un
// jeton pour envoyer une image ou une feuille de style.
app.use(
  express.static(path.join(__dirname, "public"), {
    dotfiles: "deny",
    index: "index.html",
    setHeaders(res, chemin) {
      if (chemin.includes(`${path.sep}fonts${path.sep}`)) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      }
    },
  })
);

app.use("/api", sansCache);
// Corps limité à 10 Ko : aucune route de l'API n'a besoin de plus.
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(verifierOrigine);
app.use(identifier);

// Capture les erreurs d'une route async (requêtes vers la base de données
// incluses) et les transmet au gestionnaire d'erreurs central, en bas de ce fichier.
function route(gestionnaire) {
  return (req, res, next) => {
    Promise.resolve(gestionnaire(req, res, next)).catch(next);
  };
}

// Identifiant de produit : uniquement des chiffres (refuse « 1e3 », « 0x1 », « 1.5 »…).
function lireIdProduit(valeur) {
  return /^\d{1,6}$/.test(String(valeur)) ? Number(valeur) : null;
}

/* ---------------------------- Produits ---------------------------- */

app.get("/api/produits", (req, res) => {
  const cat = typeof req.query.cat === "string" ? req.query.cat : "tous";
  const resultat = cat !== "tous" ? produits.filter((p) => p.categorie === cat) : produits;
  res.json(resultat);
});

app.get("/api/produits/:id", route(async (req, res) => {
  const produit = produitsParId.get(lireIdProduit(req.params.id));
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
  const produit = produitsParId.get(lireIdProduit(req.params.id));
  if (!produit) return res.status(404).json({ erreur: "Produit introuvable." });
  const suggestions = produits
    .filter((p) => p.id !== produit.id && p.categorie === produit.categorie)
    .slice(0, 3);
  res.json(suggestions);
});

/* ------------------------------ Avis ------------------------------- */

app.get("/api/produits/:id/avis", route(async (req, res) => {
  const produit = produitsParId.get(lireIdProduit(req.params.id));
  if (!produit) return res.status(404).json({ erreur: "Produit introuvable." });
  const [avis, moyenne] = await Promise.all([
    avisStockage.avisDuProduit(produit.id),
    avisStockage.moyenneDuProduit(produit.id),
  ]);
  res.json({ avis, moyenne });
}));

app.post(
  "/api/produits/:id/avis",
  exigerConnexion,
  limiter([{ nom: "avis", max: 20, fenetreSecondes: 3600, cle: parUtilisateur }]),
  route(async (req, res) => {
    const produit = produitsParId.get(lireIdProduit(req.params.id));
    if (!produit) return res.status(404).json({ erreur: "Produit introuvable." });

    const corps = req.body || {};
    const note = corps.note;
    const commentaire = nettoyerTexte(corps.commentaire, 500, { multiligne: true });
    if (!Number.isInteger(note) || note < 1 || note > 5) {
      return res.status(400).json({ erreur: "La note doit être un entier entre 1 et 5." });
    }

    // Le nom affiché vient de la base, pas du jeton : un compte supprimé ne
    // peut plus publier, et un nom modifié est toujours à jour.
    const auteur = await utilisateurs.trouverParId(req.utilisateur.id);
    if (!auteur) return res.status(401).json({ erreur: "Vous devez être connecté." });

    const avis = await avisStockage.enregistrerAvis({
      produitId: produit.id,
      utilisateurId: auteur.id,
      nomUtilisateur: auteur.nom,
      note,
      commentaire,
    });
    res.status(201).json(avis);
  })
);

/* --------------------------- Commandes ------------------------------ */

const MAX_LIGNES_PAR_COMMANDE = 20;
const MAX_QUANTITE_PAR_PLAT = 20;

// Valide et normalise le panier envoyé par le navigateur. Le client n'est JAMAIS
// digne de confiance : seuls l'identifiant du plat et la quantité sont lus, les
// prix et les noms viennent exclusivement du catalogue du serveur.
// Renvoie null si le panier est invalide.
function normaliserArticles(brut) {
  if (!Array.isArray(brut) || brut.length === 0 || brut.length > MAX_LIGNES_PAR_COMMANDE) {
    return null;
  }
  const quantites = new Map();
  for (const ligne of brut) {
    if (!ligne || typeof ligne !== "object") return null;
    const { id, quantite } = ligne;
    if (!produitsParId.has(id)) return null;
    if (!Number.isInteger(quantite) || quantite < 1) return null;
    const cumul = (quantites.get(id) || 0) + quantite;
    if (cumul > MAX_QUANTITE_PAR_PLAT) return null;
    quantites.set(id, cumul);
  }
  return Array.from(quantites, ([id, quantite]) => {
    const produit = produitsParId.get(id);
    return { id, nom: produit.nom, prixUnitaire: produit.prix, quantite };
  });
}

app.post(
  "/api/commandes",
  limiter([{ nom: "commande", max: 30, fenetreSecondes: 3600, cle: parIp }]),
  route(async (req, res) => {
    const articles = normaliserArticles((req.body || {}).articles);
    if (!articles) {
      return res.status(400).json({ erreur: "Panier invalide ou vide." });
    }
    // Calcul en centimes (entiers) pour éviter les erreurs d'arrondi des flottants.
    const totalCentimes = articles.reduce(
      (somme, a) => somme + Math.round(a.prixUnitaire * 100) * a.quantite,
      0
    );

    const commande = {
      id: genererId("c"),
      numero: genererNumeroCommande(),
      utilisateurId: req.utilisateur ? req.utilisateur.id : null,
      articles,
      total: totalCentimes / 100,
      date: new Date().toISOString(),
    };
    await commandesStockage.ajouterCommande(commande);

    res.status(201).json({
      numero: commande.numero,
      total: commande.total,
      message: "Commande reçue ! Vos plats arrivent bientôt. 🌱",
    });
  })
);

app.get("/api/mes-commandes", exigerConnexion, route(async (req, res) => {
  res.json(await commandesStockage.commandesDe(req.utilisateur.id));
}));

/* ---------------------------- Comptes -------------------------------- */

const LONGUEUR_MIN_MOT_DE_PASSE = 10;
const OCTETS_MAX_MOT_DE_PASSE = 72; // bcrypt ignore tout ce qui dépasse 72 octets.

app.post(
  "/api/inscription",
  limiter([{ nom: "inscription", max: 10, fenetreSecondes: 3600, cle: parIp }]),
  route(async (req, res) => {
    const corps = req.body || {};
    const nom = nettoyerTexte(corps.nom, 80);
    const email = nettoyerTexte(corps.email, 254).toLowerCase();
    const motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse : "";

    if (nom.length < 2) {
      return res.status(400).json({ erreur: "Merci d’indiquer votre nom." });
    }
    if (!emailValide(email)) {
      return res.status(400).json({ erreur: "Adresse e-mail invalide." });
    }
    if (motDePasse.length < LONGUEUR_MIN_MOT_DE_PASSE) {
      return res.status(400).json({
        erreur: `Le mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`,
      });
    }
    if (Buffer.byteLength(motDePasse, "utf8") > OCTETS_MAX_MOT_DE_PASSE) {
      return res.status(400).json({ erreur: "Le mot de passe est trop long (72 octets maximum)." });
    }

    verifierConfiguration(); // échoue avant de créer un compte si le secret JWT est invalide

    let nouvelUtilisateur;
    try {
      if (await utilisateurs.trouverParEmail(email)) throw new utilisateurs.EmailDejaUtilise();
      nouvelUtilisateur = await utilisateurs.creerUtilisateur({ nom, email, motDePasse });
    } catch (err) {
      if (err instanceof utilisateurs.EmailDejaUtilise) {
        return res.status(409).json({ erreur: "Un compte existe déjà avec cet e-mail." });
      }
      throw err;
    }

    res.cookie(NOM_COOKIE, creerJeton(nouvelUtilisateur), optionsCookie());
    res.status(201).json({ utilisateur: utilisateurs.sansMotDePasse(nouvelUtilisateur) });
  })
);

app.post(
  "/api/connexion",
  limiter([
    { nom: "connexion-ip", max: 30, fenetreSecondes: 900, cle: parIp },
    { nom: "connexion-email", max: 10, fenetreSecondes: 900, cle: parEmail },
  ]),
  route(async (req, res) => {
    const corps = req.body || {};
    const email = typeof corps.email === "string" ? corps.email.trim().slice(0, 254) : "";
    const motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse : "";

    const utilisateur = email ? await utilisateurs.trouverParEmail(email) : null;
    // Même travail (et même durée) que l'e-mail existe ou non, même message d'erreur.
    const correct = await utilisateurs.verifierMotDePasse(
      utilisateur,
      motDePasse.slice(0, OCTETS_MAX_MOT_DE_PASSE)
    );
    if (!correct) {
      return res.status(401).json({ erreur: "E-mail ou mot de passe incorrect." });
    }

    await utilisateurs.moderniserHashSiBesoin(utilisateur, motDePasse).catch((err) => {
      console.error("Mise à niveau du hachage impossible :", err.message);
    });

    res.cookie(NOM_COOKIE, creerJeton(utilisateur), optionsCookie());
    res.json({ utilisateur: utilisateurs.sansMotDePasse(utilisateur) });
  })
);

app.post("/api/deconnexion", (req, res) => {
  res.clearCookie(NOM_COOKIE, optionsEffacement());
  // Efface aussi le cookie de l'ancienne version de l'application, s'il subsiste.
  if (ANCIEN_NOM_COOKIE !== NOM_COOKIE) {
    res.clearCookie(ANCIEN_NOM_COOKIE, { path: "/" });
  }
  res.json({ ok: true });
});

app.get("/api/moi", route(async (req, res) => {
  if (!req.utilisateur) return res.json({ utilisateur: null });
  const utilisateur = await utilisateurs.trouverParId(req.utilisateur.id);
  res.json({ utilisateur: utilisateur ? utilisateurs.sansMotDePasse(utilisateur) : null });
}));

/* ------------------- Routes inconnues et erreurs --------------------- */

app.use("/api", (req, res) => {
  res.status(404).json({ erreur: "Route introuvable." });
});

app.use((req, res) => {
  res.status(404).type("text/plain; charset=utf-8").send("Page introuvable.");
});

// Gestionnaire d'erreurs central : ne renvoie JAMAIS le détail technique
// (trace, requête SQL, chemin de fichier) au navigateur ; il reste dans les journaux.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ erreur: "Requête trop volumineuse." });
  }
  if (err && (err.type === "entity.parse.failed" || err.type === "charset.unsupported")) {
    return res.status(400).json({ erreur: "Requête invalide." });
  }
  console.error(err);
  res.status(500).json({ erreur: "Erreur serveur." });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(` GreenFood en ligne sur http://localhost:${PORT}`);
  });
}

module.exports = app;
