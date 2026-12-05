// Configuration TLS de la connexion Postgres : toujours chiffrée et vérifiée hors localhost.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://u:p@db.exemple-distant.test/base?sslmode=disable&ssl=false";

const test = require("node:test");
const assert = require("node:assert/strict");
const db = require("../lib/db");

test.after(() => db.pool && db.pool.end());

test("hôte distant : certificat vérifié, et sslmode=disable de l'URL est ignoré", () => {
  assert.equal(db.pool.options.ssl.rejectUnauthorized, true);
  assert.doesNotMatch(db.pool.options.connectionString, /ssl/i);
});

test("délais maximum définis (connexion, requête)", () => {
  assert.equal(db.pool.options.connectionTimeoutMillis, 5000);
  assert.equal(db.pool.options.statement_timeout, 10000);
});

test("« localhost » dans le mot de passe ou le nom de base ne désactive PAS le chiffrement", () => {
  assert.equal(db.hoteLocal("postgresql://u:localhost@db.distant.test/base"), false);
  assert.equal(db.hoteLocal("postgresql://u:p@db.distant.test/localhost"), false);
  assert.equal(db.hoteLocal("postgresql://u:p@db.distant.test/b?x=127.0.0.1"), false);
  assert.equal(db.hoteLocal("n'importe quoi"), false);
});

test("hôtes réellement locaux reconnus (cas positif)", () => {
  assert.equal(db.hoteLocal("postgresql://u:p@localhost:5432/base"), true);
  assert.equal(db.hoteLocal("postgresql://u:p@127.0.0.1/base"), true);
  assert.equal(db.hoteLocal("postgresql://u:p@[::1]/base"), true);
});
