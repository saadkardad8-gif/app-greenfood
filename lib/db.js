// lib/db.js
// Connexion Postgres (Neon, Supabase, ou toute base Postgres accessible via
// une URL de connexion). Les comptes, commandes et avis sont stockés dans une
// vraie base de données, donc ils persistent entre les déploiements Vercel.
const { Pool } = require("pg");

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn(
    "⚠️  DATABASE_URL n'est pas définie. Définissez-la (localement dans .env, " +
      "et dans les variables d'environnement du projet Vercel) avec la chaîne " +
      "de connexion Postgres fournie par Neon ou Supabase."
  );
}

const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

// On décide « local ou non » d'après le NOM D'HÔTE analysé, jamais d'après une
// recherche de texte dans toute l'URL (un mot de passe ou un nom de base
// contenant « localhost » aurait sinon désactivé le chiffrement).
function hoteLocal(url) {
  try {
    return HOTES_LOCAUX.has(new URL(url).hostname);
  } catch (err) {
    return false;
  }
}

function configurerPool() {
  if (!connectionString) return null;

  const config = {
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    statement_timeout: 10000,
    query_timeout: 15000,
  };

  if (hoteLocal(connectionString)) {
    config.ssl = false;
  } else {
    // Connexion chiffrée ET certificat vérifié : sans vérification, un
    // attaquant placé sur le réseau pourrait se faire passer pour la base et
    // lire tous les mots de passe hachés, commandes et adresses e-mail.
    // On retire de l'URL tout paramètre ssl* qui pourrait affaiblir ce réglage.
    const url = new URL(connectionString);
    for (const cle of [...url.searchParams.keys()]) {
      if (cle.toLowerCase().startsWith("ssl")) url.searchParams.delete(cle);
    }
    config.connectionString = url.toString();
    config.ssl = { rejectUnauthorized: true };
    // Pour un fournisseur qui utilise sa propre autorité de certification
    // (ex. : Supabase en connexion directe) : collez son certificat PEM dans
    // la variable d'environnement DATABASE_CA_CERT.
    if (process.env.DATABASE_CA_CERT) config.ssl.ca = process.env.DATABASE_CA_CERT;
  }
  return new Pool(config);
}

const pool = configurerPool();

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

      -- Compteurs du limiteur de tentatives (clés anonymisées, purgées après 2 jours).
      CREATE TABLE IF NOT EXISTS limites (
        cle TEXT NOT NULL,
        debut TIMESTAMPTZ NOT NULL,
        compte INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (cle, debut)
      );
      `
    ).catch((err) => {
      schemaPret = null; // on retentera au prochain appel
      throw err;
    });
  }
  return schemaPret;
}

module.exports = { query, assurerSchema, pool, hoteLocal };
