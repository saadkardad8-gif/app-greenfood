// lib/commandes.js
const { lire, ecrire } = require("./stockage");

const FICHIER = "commandes.json";

function toutesLesCommandes() {
  return lire(FICHIER, []);
}

function commandesDe(utilisateurId) {
  return toutesLesCommandes()
    .filter((c) => c.utilisateurId === utilisateurId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function ajouterCommande(commande) {
  const liste = toutesLesCommandes();
  liste.push(commande);
  ecrire(FICHIER, liste);
  return commande;
}

module.exports = { toutesLesCommandes, commandesDe, ajouterCommande };
