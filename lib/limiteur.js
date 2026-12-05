// lib/limiteur.js
// Limiteur de tentatives (anti force brute, anti spam) stocké dans Postgres.
//
// Pourquoi la base de données et pas la mémoire : sur Vercel chaque invocation
// peut tourner dans une instance différente, donc un compteur en mémoire serait
// contourné aussi facilement qu'en relançant la requête. Le compteur est
// incrémenté de façon atomique (INSERT ... ON CONFLICT), sans course possible.
const crypto = require("node:crypto");
const db = require("./db");
const { deriver } = require("./jeton");
const { ipClient } = require("./securite");

// Les clés (adresses IP, e-mails) sont anonymisées par HMAC : la table ne
// contient aucune donnée personnelle lisible.
function anonymiser(valeur) {
  return crypto.createHmac("sha256", deriver("limiteur")).update(String(valeur)).digest("hex");
}

async function consommer(cle, { max, fenetreSecondes }) {
  await db.assurerSchema();
  const maintenant = Math.floor(Date.now() / 1000);
  const debut = maintenant - (maintenant % fenetreSecondes);

  const { rows } = await db.query(
    `INSERT INTO limites (cle, debut, compte)
     VALUES ($1, to_timestamp($2), 1)
     ON CONFLICT (cle, debut) DO UPDATE SET compte = limites.compte + 1
     RETURNING compte`,
    [cle, debut]
  );

  // Ménage occasionnel des fenêtres expirées (sans bloquer la requête).
  if (Math.random() < 0.01) {
    db.query("DELETE FROM limites WHERE debut < now() - interval '2 days'").catch(() => {});
  }

  return {
    autorise: rows[0].compte <= max,
    reessayerDans: Math.max(1, debut + fenetreSecondes - maintenant),
  };
}

// Crée un middleware Express. `regles` est une liste de { nom, max,
// fenetreSecondes, cle(req) } ; la requête est refusée dès qu'une règle est dépassée.
// Si `cle(req)` renvoie une valeur vide, la règle est ignorée.
function limiter(regles) {
  return async function middlewareLimiteur(req, res, next) {
    try {
      for (const regle of regles) {
        const valeur = regle.cle(req);
        if (!valeur) continue;
        const resultat = await consommer(`${regle.nom}:${anonymiser(valeur)}`, regle);
        if (!resultat.autorise) {
          res.setHeader("Retry-After", String(resultat.reessayerDans));
          return res
            .status(429)
            .json({ erreur: "Trop de tentatives. Réessayez dans quelques minutes." });
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

const parIp = (req) => ipClient(req);
const parUtilisateur = (req) => (req.utilisateur ? req.utilisateur.id : null);
const parEmail = (req) => {
  const email = req.body && req.body.email;
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : null;
};

module.exports = { limiter, parIp, parUtilisateur, parEmail };
