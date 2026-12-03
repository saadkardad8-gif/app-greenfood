// lib/stockage.js
// Petite couche de persistance en fichiers JSON.
//
// ATTENTION (important) : sur Vercel, le dossier du projet est en lecture
// seule au moment de l'exécution — seul /tmp est inscriptible, mais il
// n'est ni partagé entre les invocations de la fonction, ni conservé après
// un redémarrage à froid. Résultat : en production sur Vercel, les comptes,
// commandes et avis créés peuvent disparaître à tout moment. En local
// (node index.js), on écrit dans ./data et tout est bien persistant.
// Pour une vraie persistance en production, il faudra brancher une vraie
// base de données (Postgres, SQLite hébergé, Supabase, etc.).
const fs = require("fs");
const path = require("path");

const DOSSIER_DONNEES = process.env.VERCEL
  ? path.join("/tmp", "greenfood-data")
  : path.join(__dirname, "..", "data");

function assurerDossier() {
  if (!fs.existsSync(DOSSIER_DONNEES)) {
    fs.mkdirSync(DOSSIER_DONNEES, { recursive: true });
  }
}

function lire(nomFichier, valeurParDefaut) {
  assurerDossier();
  const chemin = path.join(DOSSIER_DONNEES, nomFichier);
  try {
    const contenu = fs.readFileSync(chemin, "utf-8");
    return JSON.parse(contenu);
  } catch (err) {
    return valeurParDefaut;
  }
}

function ecrire(nomFichier, donnees) {
  assurerDossier();
  const chemin = path.join(DOSSIER_DONNEES, nomFichier);
  try {
    fs.writeFileSync(chemin, JSON.stringify(donnees, null, 2));
    return true;
  } catch (err) {
    console.error(`Impossible d'écrire ${nomFichier} :`, err.message);
    return false;
  }
}

module.exports = { lire, ecrire, DOSSIER_DONNEES };
