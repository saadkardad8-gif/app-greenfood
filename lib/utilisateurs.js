// lib/utilisateurs.js
const bcrypt = require("bcryptjs");
const db = require("./db");

function genererId() {
  return "u_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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
  const id = genererId();
  await db.query(
    "INSERT INTO utilisateurs (id, nom, email, mot_de_passe_hash) VALUES ($1, $2, $3, $4)",
    [id, nom.trim(), email.toLowerCase().trim(), bcrypt.hashSync(motDePasse, 10)]
  );
  return trouverParId(id);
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
