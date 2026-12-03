// lib/utilisateurs.js
const bcrypt = require("bcryptjs");
const { lire, ecrire } = require("./stockage");

const FICHIER = "utilisateurs.json";

function tousLesUtilisateurs() {
  return lire(FICHIER, []);
}

function trouverParEmail(email) {
  const cherche = String(email || "").toLowerCase().trim();
  return tousLesUtilisateurs().find((u) => u.email === cherche);
}

function trouverParId(id) {
  return tousLesUtilisateurs().find((u) => u.id === id);
}

function genererId() {
  return "u_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function creerUtilisateur({ nom, email, motDePasse }) {
  const liste = tousLesUtilisateurs();
  const utilisateur = {
    id: genererId(),
    nom: nom.trim(),
    email: email.toLowerCase().trim(),
    motDePasseHash: bcrypt.hashSync(motDePasse, 10),
    dateCreation: new Date().toISOString(),
  };
  liste.push(utilisateur);
  ecrire(FICHIER, liste);
  return utilisateur;
}

function verifierMotDePasse(utilisateur, motDePasse) {
  return bcrypt.compareSync(motDePasse, utilisateur.motDePasseHash);
}

function sansMotDePasse(utilisateur) {
  if (!utilisateur) return null;
  const { motDePasseHash, ...reste } = utilisateur;
  return reste;
}

module.exports = {
  trouverParEmail,
  trouverParId,
  creerUtilisateur,
  verifierMotDePasse,
  sansMotDePasse,
};
