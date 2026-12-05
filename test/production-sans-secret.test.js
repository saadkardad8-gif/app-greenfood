// En production SANS JWT_SECRET valide : l'authentification doit être désactivée
// (échec fermé), jamais retomber sur une clé connue.
process.env.NODE_ENV = "production";
delete process.env.VERCEL;
delete process.env.JWT_SECRET;

const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { installerFauxDb } = require("./_faux-db");
const faux = installerFauxDb();
const app = require("../index");

let serveur, base;
test.before(async () => {
  await new Promise((ok) => (serveur = app.listen(0, "127.0.0.1", ok)));
  base = `http://127.0.0.1:${serveur.address().port}`;
});
test.after(() => serveur.close());

const MDP = "un-bon-mot-de-passe-42";
const post = (chemin, corps) =>
  fetch(base + chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });

test("sans JWT_SECRET : impossible de créer une session (500, aucun cookie)", async () => {
  const r = await post("/api/inscription", { nom: "Zoé", email: "zoe@example.com", motDePasse: MDP });
  assert.equal(r.status, 500);
  assert.deepEqual(r.headers.getSetCookie(), []);
  assert.equal(faux.etat.utilisateurs.length, 0, "aucun compte orphelin ne doit être créé");
});

test("sans JWT_SECRET : un jeton signé avec l'ancienne clé publique ne donne aucun accès", async () => {
  const forge = jwt.sign({ id: "u_1" }, "greenfood-cle-de-developpement-a-ne-pas-utiliser-en-prod");
  for (const nom of ["__Host-greenfood_session", "greenfood_session"]) {
    const r = await fetch(base + "/api/mes-commandes", { headers: { Cookie: `${nom}=${forge}` } });
    assert.equal(r.status, 401);
  }
});

test("sans JWT_SECRET : le catalogue reste accessible (cas positif) et HSTS est envoyé", async () => {
  const r = await fetch(base + "/api/produits");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("strict-transport-security"), /max-age=\d{7,}/);
  assert.match(r.headers.get("content-security-policy"), /upgrade-insecure-requests/);
});

test("JWT_SECRET trop court (< 32 caractères) : traité comme absent", async () => {
  process.env.JWT_SECRET = "court";
  const r = await post("/api/inscription", { nom: "Zoé", email: "autre@example.com", motDePasse: MDP });
  assert.equal(r.status, 500);
  assert.equal(faux.etat.utilisateurs.length, 0);
});
