// lib/utilisateurs.js
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const db = require("./db");
const { genererId } = require("./securite");

// Coût du hachage. 12 est le minimum recommandé aujourd'hui ; les anciens
// hachages (coût 10) restent valides et sont mis à niveau à la connexion.
const COUT_BCRYPT = 12;

class EmailDejaUtilise extends Error {
  constructor() {
    super("E-mail déjà utilisé");
    this.name = "EmailDejaUtilise";
  }
}

function mapLigne(ligne) {
  if (!ligne) return null;
  return {
    id: ligne.id,
    nom: ligne.nom,
    email: ligne.email,
    motDePasseHash: ligne.mot_de_passe_hash,
    dateCreation: ligne.date_creation,
  };
}

async function trouverParEmail(email) {
  await db.assurerSchema();
  const cherche = String(email || "").toLowerCase().trim();
  const { rows } = await db.query("SELECT * FROM utilisateurs WHERE email = $1", [cherche]);
  return mapLigne(rows[0]);
}

async function trouverParId(id) {
  await db.assurerSchema();
  const { rows } = await db.query("SELECT * FROM utilisateurs WHERE id = $1", [id]);
  return mapLigne(rows[0]);
}

async function creerUtilisateur({ nom, email, motDePasse }) {
  await db.assurerSchema();
  const id = genererId("u");
  // Hachage asynchrone : la version synchrone bloquerait tout le processus
  // pendant plusieurs centaines de millisecondes à chaque inscription.
  const hash = await bcrypt.hash(motDePasse, COUT_BCRYPT);
  try {
    await db.query(
      "INSERT INTO utilisateurs (id, nom, email, mot_de_passe_hash) VALUES ($1, $2, $3, $4)",
      [id, nom.trim(), email.toLowerCase().trim(), hash]
    );
  } catch (err) {
    // 23505 = violation de la contrainte UNIQUE (deux inscriptions simultanées).
    if (err && err.code === "23505") throw new EmailDejaUtilise();
    throw err;
  }
  return trouverParId(id);
}

// Hachage factice, calculé une seule fois : quand l'e-mail n'existe pas, on
// compare quand même un mot de passe à un hachage pour que la réponse prenne le
// même temps. Sans cela, le délai de réponse révèle quels e-mails ont un compte.
let hashFactice = null;
function obtenirHashFactice() {
  if (!hashFactice) {
    hashFactice = bcrypt.hash(crypto.randomBytes(16).toString("hex"), COUT_BCRYPT);
  }
  return hashFactice;
}

// `utilisateur` peut être null (e-mail inconnu) : le coût du calcul reste identique.
async function verifierMotDePasse(utilisateur, motDePasse) {
  const hash = utilisateur ? utilisateur.motDePasseHash : await obtenirHashFactice();
  const correct = await bcrypt.compare(motDePasse, hash);
  return Boolean(utilisateur) && correct;
}

// Met à niveau un ancien hachage (coût plus faible) après une connexion réussie.
async function moderniserHashSiBesoin(utilisateur, motDePasse) {
  let rondes;
  try {
    rondes = bcrypt.getRounds(utilisateur.motDePasseHash);
  } catch (err) {
    return;
  }
  if (rondes >= COUT_BCRYPT) return;
  const nouveauHash = await bcrypt.hash(motDePasse, COUT_BCRYPT);
  await db.query("UPDATE utilisateurs SET mot_de_passe_hash = $1 WHERE id = $2", [
    nouveauHash,
    utilisateur.id,
  ]);
}

function sansMotDePasse(utilisateur) {
  if (!utilisateur) return null;
  const { motDePasseHash, ...reste } = utilisateur;
  return reste;
}

module.exports = {
  EmailDejaUtilise,
  trouverParEmail,
  trouverParId,
  creerUtilisateur,
  verifierMotDePasse,
  moderniserHashSiBesoin,
  sansMotDePasse,
};
