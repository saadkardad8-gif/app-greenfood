// lib/jeton.js
// Authentification sans session serveur (adaptée au serverless) : l'identifiant
// de l'utilisateur est signé dans un JWT stocké dans un cookie httpOnly.
//
// Règle de sécurité : il n'existe AUCUNE clé de secours connue. Sans
// JWT_SECRET valide en production, l'authentification est désactivée (les
// connexions échouent et aucun jeton n'est accepté) au lieu de retomber sur une
// clé publique qui permettrait de forger la session de n'importe quel compte.
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const { EN_PRODUCTION } = require("./securite");

// Le préfixe « __Host- » oblige le navigateur à n'accepter le cookie que s'il est
// Secure, sans attribut Domain et avec Path=/ : il ne peut pas être écrasé par un
// sous-domaine. Il exige HTTPS, donc il n'est utilisé qu'en production.
const NOM_COOKIE = EN_PRODUCTION ? "__Host-greenfood_session" : "greenfood_session";
const ANCIEN_NOM_COOKIE = "greenfood_session";

const DUREE_JOURS = 7;
const ALGORITHME = "HS256";
const EMETTEUR = "greenfood";
const AUDIENCE = "greenfood-web";
const LONGUEUR_MIN_SECRET = 32;

let secretDeveloppement = null;
let erreurSecretDejaSignalee = false;

function secret() {
  const fourni = process.env.JWT_SECRET;
  if (fourni && fourni.length >= LONGUEUR_MIN_SECRET) return fourni;

  if (EN_PRODUCTION) {
    throw new Error(
      `JWT_SECRET est absent ou trop court (${LONGUEUR_MIN_SECRET} caractères minimum) : ` +
        "l'authentification est désactivée tant qu'il n'est pas défini."
    );
  }
  // En local : clé aléatoire propre au processus (les sessions sautent au
  // redémarrage, ce qui est sans importance en développement).
  if (!secretDeveloppement) {
    secretDeveloppement = crypto.randomBytes(48).toString("hex");
    console.warn("[GreenFood] JWT_SECRET non défini : clé aléatoire temporaire utilisée en local.");
  }
  return secretDeveloppement;
}

// Clé dérivée pour un usage précis (ex. : anonymiser les clés du limiteur),
// afin de ne jamais réutiliser directement le secret de signature.
function deriver(contexte) {
  return crypto.createHmac("sha256", secret()).update(contexte).digest();
}

// Lève une erreur si la configuration ne permet pas de signer des jetons. À appeler
// avant toute action irréversible (ex. : créer un compte) qui précède la connexion.
function verifierConfiguration() {
  secret();
}

function creerJeton(utilisateur) {
  // Le jeton ne contient que l'identifiant : le nom et l'e-mail sont relus en
  // base, donc un changement de profil ne laisse pas de données périmées.
  return jwt.sign({}, secret(), {
    algorithm: ALGORITHME,
    subject: utilisateur.id,
    issuer: EMETTEUR,
    audience: AUDIENCE,
    expiresIn: `${DUREE_JOURS}d`,
  });
}

function verifierJeton(jeton) {
  let cle;
  try {
    cle = secret();
  } catch (err) {
    if (!erreurSecretDejaSignalee) {
      erreurSecretDejaSignalee = true;
      console.error("[GreenFood] " + err.message);
    }
    return null;
  }
  try {
    // L'algorithme est imposé : on refuse « none » et toute confusion d'algorithme.
    const charge = jwt.verify(jeton, cle, {
      algorithms: [ALGORITHME],
      issuer: EMETTEUR,
      audience: AUDIENCE,
    });
    return typeof charge.sub === "string" && charge.sub ? { id: charge.sub } : null;
  } catch (err) {
    return null;
  }
}

function optionsCookie() {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: EN_PRODUCTION,
    maxAge: DUREE_JOURS * 24 * 60 * 60 * 1000,
    path: "/",
  };
}

function optionsEffacement() {
  const { maxAge, ...reste } = optionsCookie();
  return reste;
}

module.exports = {
  verifierConfiguration,
  creerJeton,
  verifierJeton,
  deriver,
  optionsCookie,
  optionsEffacement,
  NOM_COOKIE,
  ANCIEN_NOM_COOKIE,
};
