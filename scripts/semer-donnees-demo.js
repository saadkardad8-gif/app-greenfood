// scripts/semer-donnees-demo.js
//
// Crée quelques comptes fictifs avec des commandes et des avis, pour
// tester l'app sans tout créer à la main.
//
// Usage : node scripts/semer-donnees-demo.js
//
// Écrit dans la base pointée par DATABASE_URL (voir lib/db.js) — donc dans
// votre .env local, ou dans la vraie base de production si vous pointez ce
// script vers elle. Les comptes utilisent toujours le vrai hachage bcrypt,
// jamais un mot de passe en clair stocké tel quel.

if (!process.env.VERCEL) {
  require("dotenv").config();
}

const utilisateurs = require("../lib/utilisateurs");
const commandes = require("../lib/commandes");
const avis = require("../lib/avis");

const COMPTES_DEMO = [
  { nom: "Camille Rousseau", email: "camille.rousseau@example.com", motDePasse: "GreenFood2026!" },
  { nom: "Lucas Bernard",    email: "lucas.bernard@example.com",    motDePasse: "Avocat123!" },
  { nom: "Inès Fontaine",    email: "ines.fontaine@example.com",    motDePasse: "Quinoa456!" },
];

async function creerOuRecuperer(compte) {
  const existant = await utilisateurs.trouverParEmail(compte.email);
  if (existant) {
    console.log(`• ${compte.email} existe déjà, inchangé.`);
    return existant;
  }
  const u = await utilisateurs.creerUtilisateur(compte);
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

  console.log("\nComptes de démonstration prêts (mot de passe entre parenthèses) :");
  COMPTES_DEMO.forEach((c) => console.log(`  - ${c.email} (${c.motDePasse})`));
  process.exit(0);
}

main().catch((err) => {
  console.error("Erreur pendant le semis des données de démo :", err);
  process.exit(1);
});
