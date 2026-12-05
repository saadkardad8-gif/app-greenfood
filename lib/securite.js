// lib/securite.js
// Utilitaires de sécurité partagés : identifiants non devinables, nettoyage des
// textes saisis, adresse IP du client, en-têtes HTTP de sécurité et contrôle
// d'origine des requêtes (défense en profondeur contre le CSRF).
const crypto = require("node:crypto");

const EN_PRODUCTION = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

/* --------------------------- Identifiants ---------------------------- */

// Math.random() et Date.now() sont prévisibles : on utilise le générateur
// cryptographique du système pour tout identifiant exposé aux clients.
function genererId(prefixe) {
  return `${prefixe}_${crypto.randomBytes(12).toString("hex")}`;
}

function genererNumeroCommande() {
  return "GF-" + crypto.randomBytes(5).toString("hex").toUpperCase();
}

/* ------------------------- Nettoyage des textes ----------------------- */

// Caractères de contrôle, séparateurs invisibles et marques bidirectionnelles
// (utilisées pour tromper l'affichage d'un nom ou d'un commentaire).
const INTERDITS_LIGNE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g;
const INTERDITS_BLOC = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g;

// Renvoie "" si la valeur n'est pas une chaîne (on ne convertit jamais un
// objet ou un tableau en texte : cela masquerait une requête malformée).
function nettoyerTexte(valeur, max, { multiligne = false } = {}) {
  if (typeof valeur !== "string") return "";
  const propre = valeur
    .normalize("NFC")
    .replace(multiligne ? INTERDITS_BLOC : INTERDITS_LIGNE, "")
    .trim();
  return Array.from(propre).slice(0, max).join("");
}

function emailValide(email) {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

/* ----------------------------- Réseau -------------------------------- */

// Sur Vercel, l'adresse du client est fournie (et réécrite, donc non
// falsifiable) par la plateforme. Ailleurs, on ne fait jamais confiance à
// X-Forwarded-For, qu'un client peut forger librement.
function ipClient(req) {
  if (process.env.VERCEL) {
    const transmise = req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"];
    if (typeof transmise === "string" && transmise) {
      return transmise.split(",")[0].trim().slice(0, 64);
    }
  }
  return (req.socket && req.socket.remoteAddress) || "inconnue";
}

/* ------------------------- En-têtes de sécurité ----------------------- */

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(EN_PRODUCTION ? ["upgrade-insecure-requests"] : []),
].join("; ");

function enTetesSecurite(req, res, next) {
  res.setHeader("Content-Security-Policy", CSP);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()"
  );
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  if (EN_PRODUCTION) {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  }
  next();
}

// Les réponses de l'API dépendent de l'utilisateur connecté : jamais de cache
// partagé (CDN, proxy) ni de cache disque du navigateur.
function sansCache(req, res, next) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Vary", "Cookie");
  next();
}

// Refuse toute requête modifiant des données qui provient d'un autre site.
// Le cookie SameSite=Strict empêche déjà l'envoi du cookie de session ; ce
// contrôle ajoute une seconde barrière, indépendante du navigateur.
function verifierOrigine(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();

  const origine = req.headers.origin;
  const siteFetch = req.headers["sec-fetch-site"];
  let autorise = true;

  if (origine) {
    try {
      autorise = new URL(origine).host === req.headers.host;
    } catch (err) {
      autorise = false;
    }
  } else if (siteFetch) {
    autorise = siteFetch === "same-origin" || siteFetch === "none";
  }

  if (!autorise) return res.status(403).json({ erreur: "Requête refusée." });
  next();
}

module.exports = {
  EN_PRODUCTION,
  genererId,
  genererNumeroCommande,
  nettoyerTexte,
  emailValide,
  ipClient,
  enTetesSecurite,
  sansCache,
  verifierOrigine,
};
