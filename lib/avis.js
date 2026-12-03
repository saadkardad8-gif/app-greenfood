// lib/avis.js
const { lire, ecrire } = require("./stockage");

const FICHIER = "avis.json";

function tousLesAvis() {
  return lire(FICHIER, []);
}

function avisDuProduit(produitId) {
  return tousLesAvis()
    .filter((a) => a.produitId === produitId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function moyenneDuProduit(produitId) {
  const avis = avisDuProduit(produitId);
  if (avis.length === 0) return null;
  const somme = avis.reduce((s, a) => s + a.note, 0);
  return Math.round((somme / avis.length) * 10) / 10;
}

// Un avis par utilisateur et par produit : on met à jour s'il existe déjà.
function enregistrerAvis({ produitId, utilisateurId, nomUtilisateur, note, commentaire }) {
  const liste = tousLesAvis();
  const existant = liste.find(
    (a) => a.produitId === produitId && a.utilisateurId === utilisateurId
  );
  if (existant) {
    existant.note = note;
    existant.commentaire = commentaire;
    existant.date = new Date().toISOString();
    ecrire(FICHIER, liste);
    return existant;
  }
  const nouvelAvis = {
    id: "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    produitId,
    utilisateurId,
    nomUtilisateur,
    note,
    commentaire,
    date: new Date().toISOString(),
  };
  liste.push(nouvelAvis);
  ecrire(FICHIER, liste);
  return nouvelAvis;
}

module.exports = { tousLesAvis, avisDuProduit, moyenneDuProduit, enregistrerAvis };
