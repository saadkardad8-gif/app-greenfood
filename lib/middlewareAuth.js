// lib/middlewareAuth.js
const { verifierJeton, NOM_COOKIE } = require("./jeton");

// Lit le cookie de session s'il existe et attache req.utilisateur (ou null).
// Ne bloque jamais la requête : à utiliser sur toutes les routes.
function identifier(req, res, next) {
  const jeton = req.cookies ? req.cookies[NOM_COOKIE] : null;
  req.utilisateur = jeton ? verifierJeton(jeton) : null;
  next();
}

// À utiliser après `identifier` sur les routes qui exigent d'être connecté.
function exigerConnexion(req, res, next) {
  if (!req.utilisateur) {
    return res.status(401).json({ erreur: "Vous devez être connecté." });
  }
  next();
}

module.exports = { identifier, exigerConnexion };
