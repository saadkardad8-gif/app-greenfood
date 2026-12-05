// En production AVEC un JWT_SECRET valide : cookie __Host-, Secure, HttpOnly, Strict.
process.env.NODE_ENV = "production";
delete process.env.VERCEL;
process.env.JWT_SECRET = "secret-de-production-" + "y".repeat(40);

const test = require("node:test");
const assert = require("node:assert/strict");
const { installerFauxDb } = require("./_faux-db");
installerFauxDb();
const app = require("../index");

let serveur, base;
test.before(async () => {
  await new Promise((ok) => (serveur = app.listen(0, "127.0.0.1", ok)));
  base = `http://127.0.0.1:${serveur.address().port}`;
});
test.after(() => serveur.close());

test("cookie de session : __Host-, Secure, HttpOnly, SameSite=Strict, sans Domain", async () => {
  const r = await fetch(base + "/api/inscription", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nom: "Zoé", email: "zoe@example.com", motDePasse: "un-bon-mot-de-passe-42" }),
  });
  assert.equal(r.status, 201);
  const cookie = r.headers.getSetCookie()[0];
  assert.match(cookie, /^__Host-greenfood_session=/);
  assert.match(cookie, /;\s*Secure/i);
  assert.match(cookie, /;\s*HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Path=\//);
  assert.doesNotMatch(cookie, /Domain=/i);

  // Cas positif : la session créée fonctionne.
  const moi = await fetch(base + "/api/moi", { headers: { Cookie: cookie.split(";")[0] } });
  assert.equal((await moi.json()).utilisateur.email, "zoe@example.com");
});
