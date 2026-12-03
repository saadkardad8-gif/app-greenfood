// scripts/semer-donnees-demo.js
//
// Crée quelques comptes fictifs avec des commandes et des avis, pour
// tester l'app en local sans tout créer à la main.
//
// Usage : node scripts/semer-donnees-demo.js
//
// ⚠️ N'écrit que dans ./data (voir lib/stockage.js) : sur Vercel ce
// script n'a aucun effet sur les données déjà vues en production.
// Pour avoir ces comptes sur le site déployé, il faut les créer via
// le vrai formulaire d'inscription (app-greenfood.vercel.app/inscription.html).

const utilisateurs = require("../lib/utilisateurs");
const commandes = require("../lib/commandes");
const avis = require("../lib/avis");

const COMPTES_DEMO = [
  { nom: "Camille Rousseau", email: "camille.rousseau@example.com", motDePasse: "GreenFood2026!" },
  { nom: "Lucas Bernard",    email: "lucas.bernard@example.com",    motDePasse: "Avocat123!" },
  { nom: "Inès Fontaine",    email: "ines.fontaine@example.com",    motDePasse: "Quinoa456!" },
];

function creerOuRecuperer(compte) {
  const existant = utilisateurs.trouverParEmail(compte.email);
  if (existant) {
    console.log(`• ${compte.email} existe déjà, inchangé.`);
    return existant;
  }
  const u = utilisateurs.creerUtilisateur(compte);
  console.log(`✓ Compte créé : ${compte.nom} <${compte.email}>`);
  return u;
}

function commandeDemo(utilisateurId, articles) {
  const total = articles.reduce((s, a) => s + a.prixUnitaire * a.quantite, 0);
  commandes.ajouterCommande({
    id: "c_demo_" + Math.random().toString(36).slice(2, 9),
    numero: "GF-" + Math.floor(100000 + Math.random() * 900000),
    utilisateurId,
    articles,
    total: Number(total.toFixed(2)),
    date: new Date().toISOString(),
  });
}

const camille = creerOuRecuperer(COMPTES_DEMO[0]);
const lucas = creerOuRecuperer(COMPTES_DEMO[1]);
const ines = creerOuRecuperer(COMPTES_DEMO[2]);

commandeDemo(camille.id, [
  { id: 1, nom: "Bol Buddha quinoa", prixUnitaire: 11.5, quantite: 1 },
  { id: 9, nom: "Jus vert détox", prixUnitaire: 5.5, quantite: 1 },
]);
commandeDemo(lucas.id, [
  { id: 7, nom: "Wrap saumon-avocat", prixUnitaire: 11.9, quantite: 2 },
]);
commandeDemo(ines.id, [
  { id: 4, nom: "Salade kale & figue", prixUnitaire: 10.9, quantite: 1 },
  { id: 6, nom: "Soupe miso verte", prixUnitaire: 6.9, quantite: 1 },
]);

avis.enregistrerAvis({ produitId: 1, utilisateurId: camille.id, nomUtilisateur: camille.nom, note: 5, commentaire: "Mon bol préféré, je le recommande les yeux fermés !" });
avis.enregistrerAvis({ produitId: 7, utilisateurId: lucas.id, nomUtilisateur: lucas.nom, note: 4, commentaire: "Très frais, juste un peu petit pour le prix." });
avis.enregistrerAvis({ produitId: 4, utilisateurId: ines.id, nomUtilisateur: ines.nom, note: 5, commentaire: "La vinaigrette au miel est excellente." });

console.log("\nComptes de démonstration prêts (mot de passe entre parenthèses) :");
COMPTES_DEMO.forEach((c) => console.log(`  - ${c.email} (${c.motDePasse})`));
