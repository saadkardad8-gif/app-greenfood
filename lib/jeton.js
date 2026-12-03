// lib/jeton.js
// Authentification sans session serveur (adaptée au serverless) : on
// signe les informations de l'utilisateur dans un JWT stocké dans un
// cookie httpOnly plutôt que dans une session en mémoire.
const jwt = require("jsonwebtoken");

const SECRET =
  process.env.JWT_SECRET || "greenfood-cle-de-developpement-a-ne-pas-utiliser-en-prod";
const NOM_COOKIE = "greenfood_session";
const DUREE_JOURS = 7;

if (!process.env.JWT_SECRET) {
  console.warn(
    "[GreenFood] JWT_SECRET n'est pas défini : une clé de développement est utilisée. " +
      "Définissez la variable d'environnement JWT_SECRET sur Vercel avant la mise en production."
  );
}

function creerJeton(utilisateur) {
  return jwt.sign(
    { id: utilisateur.id, nom: utilisateur.nom, email: utilisateur.email },
    SECRET,
    { expiresIn: `${DUREE_JOURS}d` }
  );
}

function verifierJeton(jeton) {
  try {
    return jwt.verify(jeton, SECRET);
  } catch (err) {
    return null;
  }
}

function optionsCookie() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || !!process.env.VERCEL,
    maxAge: DUREE_JOURS * 24 * 60 * 60 * 1000,
    path: "/",
  };
}

module.exports = { creerJeton, verifierJeton, optionsCookie, NOM_COOKIE };
