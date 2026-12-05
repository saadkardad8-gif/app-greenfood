// scripts/semer-donnees-demo.js
//
// Crée quelques comptes fictifs avec des commandes et des avis, pour
// tester l'app sans tout créer à la main.
//
// Usage : node scripts/semer-donnees-demo.js
//
// DÉVELOPPEMENT UNIQUEMENT. Le script refuse de s'exécuter si la base n'est pas
// locale : des comptes de démonstration dans la vraie base seraient des portes
// d'entrée. Les mots de passe sont générés au hasard à chaque exécution (rien de
// secret ne doit figurer dans ce dépôt, qui est public) et affichés une seule fois.

if (!process.env.VERCEL) {
  require("dotenv").config();
}

const crypto = require("node:crypto");

const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
function baseLocale() {
  try {
    return HOTES_LOCAUX.has(new URL(process.env.DATABASE_URL || "").hostname);
  } catch (err) {
    return false;
  }
}
if (process.env.VERCEL || process.env.NODE_ENV === "production" || !baseLocale()) {
  console.error(
    "Refus : ce script ne s'exécute que sur une base Postgres locale (DATABASE_URL vers localhost)."
  );
  process.exit(1);
}

const utilisateurs = require("../lib/utilisateurs");
const commandes = require("../lib/commandes");
const avis = require("../lib/avis");

const motDePasseAleatoire = () => crypto.randomBytes(12).toString("base64url");

const COMPTES_DEMO = [
  { nom: "Camille Rousseau", email: "camille.rousseau@example.com", motDePasse: motDePasseAleatoire() },
  { nom: "Lucas Bernard",    email: "lucas.bernard@example.com",    motDePasse: motDePasseAleatoire() },
  { nom: "Inès Fontaine",    email: "ines.fontaine@example.com",    motDePasse: motDePasseAleatoire() },
];
const comptesCrees = new Set();

async function creerOuRecuperer(compte) {
  const existant = await utilisateurs.trouverParEmail(compte.email);
  if (existant) {
    console.log(`• ${compte.email} existe déjà, inchangé.`);
    return existant;
  }
  const u = await utilisateurs.creerUtilisateur(compte);
  comptesCrees.add(compte.email);
  console.log(`✓ Compte créé : ${compte.nom} <${compte.email}>`);
  return u;
}

async function commandeDemo(utilisateurId, articles) {
  const total = articles.reduce((s, a) => s + a.prixUnitaire * a.quantite, 0);
  await commandes.ajouterCommande({
    id: "c_demo_" + Math.random().toString(36).slice(2, 9),
    numero: "GF-" + Math.floor(100000 + Math.random() * 900000),
    utilisateurId,
    articles,
    total: Number(total.toFixed(2)),
    date: new Date().toISOString(),
  });
}

async function main() {
  const camille = await creerOuRecuperer(COMPTES_DEMO[0]);
  const lucas = await creerOuRecuperer(COMPTES_DEMO[1]);
  const ines = await creerOuRecuperer(COMPTES_DEMO[2]);

  await commandeDemo(camille.id, [
    { id: 1, nom: "Bol Buddha quinoa", prixUnitaire: 11.5, quantite: 1 },
    { id: 9, nom: "Jus vert détox", prixUnitaire: 5.5, quantite: 1 },
  ]);
  await commandeDemo(lucas.id, [
    { id: 7, nom: "Wrap saumon-avocat", prixUnitaire: 11.9, quantite: 2 },
  ]);
  await commandeDemo(ines.id, [
    { id: 4, nom: "Salade kale & figue", prixUnitaire: 10.9, quantite: 1 },
    { id: 6, nom: "Soupe miso verte", prixUnitaire: 6.9, quantite: 1 },
  ]);

  await avis.enregistrerAvis({ produitId: 1, utilisateurId: camille.id, nomUtilisateur: camille.nom, note: 5, commentaire: "Mon bol préféré, je le recommande les yeux fermés !" });
  await avis.enregistrerAvis({ produitId: 7, utilisateurId: lucas.id, nomUtilisateur: lucas.nom, note: 4, commentaire: "Très frais, juste un peu petit pour le prix." });
  await avis.enregistrerAvis({ produitId: 4, utilisateurId: ines.id, nomUtilisateur: ines.nom, note: 5, commentaire: "La vinaigrette au miel est excellente." });

  console.log("\nComptes créés cette fois-ci (mot de passe entre parenthèses, affiché une seule fois) :");
  COMPTES_DEMO.filter((c) => comptesCrees.has(c.email)).forEach((c) =>
    console.log(`  - ${c.email} (${c.motDePasse})`)
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("Erreur pendant le semis des données de démo :", err);
  process.exit(1);
});
