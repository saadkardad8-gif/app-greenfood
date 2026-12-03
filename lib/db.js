// lib/db.js
// Connexion Postgres (Neon, Supabase, ou toute base Postgres accessible via
// une URL de connexion). Remplace l'ancien stockage par fichiers JSON
// (lib/stockage.js), qui ne survivait pas sur l'environnement serverless de
// Vercel : les comptes, commandes et avis sont maintenant stockés dans une
// vraie base de données, donc ils persistent entre les déploiements.
const { Pool } = require("pg");

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn(
    "⚠️  DATABASE_URL n'est pas définie. Définissez-la (localement dans .env, " +
      "et dans les variables d'environnement du projet Vercel) avec la chaîne " +
      "de connexion Postgres fournie par Neon ou Supabase."
  );
}

// Neon et Supabase exigent une connexion chiffrée (TLS). Une base locale sur
// localhost n'en a pas besoin.
const estLocal = Boolean(connectionString) && /localhost|127\.0\.0\.1/.test(connectionString);

const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: estLocal ? false : { rejectUnauthorized: false },
      max: 5,
    })
  : null;

function requerirPool() {
  if (!pool) {
    throw new Error(
      "Base de données non configurée : la variable d'environnement DATABASE_URL est absente."
    );
  }
  return pool;
}

function query(texte, valeurs) {
  return requerirPool().query(texte, valeurs);
}

let schemaPret = null;

// Crée les tables si elles n'existent pas encore. Idempotent : peut être
// appelé à chaque invocation de fonction serverless sans risque.
function assurerSchema() {
  if (!schemaPret) {
    schemaPret = query(
      `
      CREATE TABLE IF NOT EXISTS utilisateurs (
        id TEXT PRIMARY KEY,
        nom TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        mot_de_passe_hash TEXT NOT NULL,
        date_creation TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS commandes (
        id TEXT PRIMARY KEY,
        numero TEXT NOT NULL,
        utilisateur_id TEXT REFERENCES utilisateurs(id) ON DELETE SET NULL,
        articles JSONB NOT NULL,
        total NUMERIC(10,2) NOT NULL,
        date TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS avis (
        id TEXT PRIMARY KEY,
        produit_id INTEGER NOT NULL,
        utilisateur_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
        nom_utilisateur TEXT NOT NULL,
        note INTEGER NOT NULL CHECK (note BETWEEN 1 AND 5),
        commentaire TEXT,
        date TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (produit_id, utilisateur_id)
      );
      `
    ).catch((err) => {
      schemaPret = null; // on retentera au prochain appel
      throw err;
    });
  }
  return schemaPret;
}

module.exports = { query, assurerSchema, pool };
