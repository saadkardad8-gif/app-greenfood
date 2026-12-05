// test/securite.test.js
// Lancer avec : npm test
// Chaque test prouve une protection avec un cas NÉGATIF (l'attaque est refusée)
// et, quand c'est pertinent, un cas POSITIF (l'usage normal fonctionne encore).
process.env.NODE_ENV = "test";
delete process.env.VERCEL;
const SECRET = "secret-de-test-" + "x".repeat(40);
process.env.JWT_SECRET = SECRET;

const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

const { installerFauxDb } = require("./_faux-db");
const faux = installerFauxDb();

const app = require("../index");
const jeton = require("../lib/jeton");
const { nettoyerTexte } = require("../lib/securite");
const utilisateurs = require("../lib/utilisateurs");

let serveur;
let base;
test.before(async () => {
  await new Promise((ok) => (serveur = app.listen(0, "127.0.0.1", ok)));
  base = `http://127.0.0.1:${serveur.address().port}`;
});
test.after(() => serveur.close());

async function appeler(chemin, { methode = "GET", corps, cookie, entetes = {}, brut } = {}) {
  const reponse = await fetch(base + chemin, {
    method: methode,
    headers: {
      ...(corps !== undefined || brut !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...entetes,
    },
    body: brut !== undefined ? brut : corps !== undefined ? JSON.stringify(corps) : undefined,
  });
  const texte = await reponse.text();
  let json = null;
  try { json = JSON.parse(texte); } catch (e) { /* page non JSON */ }
  return { statut: reponse.status, json, texte, entetes: reponse.headers };
}

const cookieDe = (r) => r.entetes.getSetCookie().map((c) => c.split(";")[0]).join("; ");

/* ------------------------------ En-têtes ------------------------------ */

test("en-têtes : CSP stricte, nosniff, anti-clickjacking, pas de X-Powered-By", async () => {
  const r = await appeler("/index.html");
  assert.equal(r.statut, 200);
  const csp = r.entetes.get("content-security-policy");
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.equal(r.entetes.get("x-content-type-options"), "nosniff");
  assert.equal(r.entetes.get("x-frame-options"), "DENY");
  assert.equal(r.entetes.get("referrer-policy"), "no-referrer");
  assert.equal(r.entetes.get("x-powered-by"), null);
});

test("CSP : aucune page HTML ne contient de script, style ou gestionnaire inline", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const dossier = path.join(__dirname, "..", "public");
  for (const f of fs.readdirSync(dossier).filter((n) => n.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(dossier, f), "utf8");
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/i, `${f} : script inline`);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${f} : gestionnaire d'événement inline`);
    assert.doesNotMatch(html, /\sstyle\s*=/i, `${f} : attribut style inline`);
    assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/i, `${f} : ressource externe`);
  }
});

test("l'API n'est jamais mise en cache", async () => {
  const r = await appeler("/api/produits");
  assert.equal(r.entetes.get("cache-control"), "no-store");
});

test("route API inconnue : 404 JSON, sans détail technique", async () => {
  const r = await appeler("/api/inexistante");
  assert.equal(r.statut, 404);
  assert.deepEqual(r.json, { erreur: "Route introuvable." });
});

test("les fichiers cachés (.env, .git) ne sont jamais servis", async () => {
  for (const chemin of ["/.env", "/.git/config", "/../package.json", "/%2e%2e/package.json"]) {
    const r = await appeler(chemin);
    assert.ok([403, 404].includes(r.statut), `${chemin} -> ${r.statut}`);
    assert.doesNotMatch(r.texte, /DATABASE_URL|bcryptjs/);
  }
});

/* ------------------------------- Corps -------------------------------- */

test("JSON malformé : 400 propre, pas de trace d'exécution", async () => {
  const r = await appeler("/api/connexion", { methode: "POST", brut: "{pas du json" });
  assert.equal(r.statut, 400);
  assert.doesNotMatch(r.texte, /at |node_modules|SyntaxError/);
});

test("corps trop volumineux : 413", async () => {
  const r = await appeler("/api/connexion", { methode: "POST", corps: { email: "a".repeat(20000) } });
  assert.equal(r.statut, 413);
});

/* --------------------------- Jetons (unitaire) ------------------------ */

test("jeton : un jeton valide est accepté (cas positif)", () => {
  const j = jeton.creerJeton({ id: "u_abc" });
  assert.deepEqual(jeton.verifierJeton(j), { id: "u_abc" });
});

test("jeton : refusé s'il est signé avec l'ancienne clé de développement publique", () => {
  const forge = jwt.sign({ id: "u_abc" }, "greenfood-cle-de-developpement-a-ne-pas-utiliser-en-prod");
  assert.equal(jeton.verifierJeton(forge), null);
});

test("jeton : refusé avec l'algorithme « none » (aucune signature)", () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const forge = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "u_abc", iss: "greenfood", aud: "greenfood-web" })}.`;
  assert.equal(jeton.verifierJeton(forge), null);
});

test("jeton : refusé s'il est expiré, mal émis ou destiné à un autre public", () => {
  const options = { algorithm: "HS256", subject: "u_abc", issuer: "greenfood", audience: "greenfood-web" };
  assert.equal(jeton.verifierJeton(jwt.sign({}, SECRET, { ...options, expiresIn: -10 })), null);
  assert.equal(jeton.verifierJeton(jwt.sign({}, SECRET, { ...options, issuer: "autre", expiresIn: "1h" })), null);
  assert.equal(jeton.verifierJeton(jwt.sign({}, SECRET, { ...options, audience: "autre", expiresIn: "1h" })), null);
  assert.equal(jeton.verifierJeton(jwt.sign({}, SECRET, { ...options, expiresIn: "1h" }))?.id, "u_abc"); // positif
});

test("jeton : refusé s'il est signé avec HS512 (algorithme imposé)", () => {
  const j = jwt.sign({}, SECRET, { algorithm: "HS512", subject: "u_abc", issuer: "greenfood", audience: "greenfood-web", expiresIn: "1h" });
  assert.equal(jeton.verifierJeton(j), null);
});

/* ------------------------------ Textes -------------------------------- */

test("nettoyerTexte : retire contrôles et marques bidirectionnelles, refuse les non-chaînes", () => {
  assert.equal(nettoyerTexte("  Zoé\u0000\u202e  ", 80), "Zoé");
  assert.equal(nettoyerTexte({ toString: () => "x" }, 80), "");
  assert.equal(nettoyerTexte(["a"], 80), "");
  assert.equal(nettoyerTexte("a".repeat(100), 10).length, 10);
  assert.equal(nettoyerTexte("ligne1\nligne2", 50, { multiligne: true }), "ligne1\nligne2");
  assert.equal(nettoyerTexte("ligne1\nligne2", 50), "ligne1ligne2");
});

/* ------------------------------ Comptes ------------------------------- */

const MDP = "un-bon-mot-de-passe-42";

test("inscription : refus d'un mot de passe trop court, trop long ou non textuel", async () => {
  const c = (motDePasse) => ({ nom: "Zoé", email: "zoe@example.com", motDePasse });
  for (const mdp of ["court", "a".repeat(73), ["tableau"], { a: 1 }, 12345678901234]) {
    const r = await appeler("/api/inscription", { methode: "POST", corps: c(mdp) });
    assert.equal(r.statut, 400, `mot de passe ${JSON.stringify(mdp)}`);
  }
  assert.equal(faux.etat.utilisateurs.length, 0);
});

test("inscription : refus d'un nom ou d'un e-mail qui n'est pas une chaîne", async () => {
  const r1 = await appeler("/api/inscription", { methode: "POST", corps: { nom: { $ne: 1 }, email: "a@b.fr", motDePasse: MDP } });
  const r2 = await appeler("/api/inscription", { methode: "POST", corps: { nom: "Zoé", email: ["a@b.fr"], motDePasse: MDP } });
  assert.equal(r1.statut, 400);
  assert.equal(r2.statut, 400);
});

let cookieSession;
test("inscription : cookie HttpOnly + SameSite=Strict, mot de passe jamais renvoyé (cas positif)", async () => {
  const r = await appeler("/api/inscription", {
    methode: "POST",
    corps: { nom: "  <img src=x onerror=alert(1)>  ", email: "  Zoe@Example.com ", motDePasse: MDP },
  });
  assert.equal(r.statut, 201);
  const cookie = r.entetes.getSetCookie()[0];
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Path=\//);
  assert.doesNotMatch(JSON.stringify(r.json), /hash|motDePasse/i);
  assert.equal(r.json.utilisateur.email, "zoe@example.com");
  // Le serveur stocke le texte tel quel ; c'est l'affichage (echapperHtml) qui neutralise le HTML.
  assert.equal(r.json.utilisateur.nom, "<img src=x onerror=alert(1)>");
  cookieSession = cookieDe(r);
  // Le hachage est un bcrypt de coût >= 12.
  assert.match(faux.etat.utilisateurs[0].mot_de_passe_hash, /^\$2[aby]\$12\$/);
});

test("inscription : e-mail déjà pris -> 409 (insensible à la casse)", async () => {
  const r = await appeler("/api/inscription", {
    methode: "POST",
    corps: { nom: "Autre", email: "ZOE@example.com", motDePasse: MDP },
  });
  assert.equal(r.statut, 409);
});

test("connexion : même message et même statut pour e-mail inconnu et mauvais mot de passe", async () => {
  const inconnu = await appeler("/api/connexion", { methode: "POST", corps: { email: "personne@example.com", motDePasse: MDP } });
  const faux_mdp = await appeler("/api/connexion", { methode: "POST", corps: { email: "zoe@example.com", motDePasse: "mauvais-mot-de-passe" } });
  assert.equal(inconnu.statut, 401);
  assert.equal(faux_mdp.statut, 401);
  assert.deepEqual(inconnu.json, faux_mdp.json);
});

test("connexion : un e-mail inconnu coûte autant de calcul qu'un compte existant (anti-énumération)", async () => {
  const debut = process.hrtime.bigint();
  assert.equal(await utilisateurs.verifierMotDePasse(null, "quelque-chose"), false);
  const ms = Number(process.hrtime.bigint() - debut) / 1e6;
  assert.ok(ms > 30, `comparaison factice trop rapide (${ms} ms) : le hachage n'est pas calculé`);
});

test("connexion : valeurs non textuelles refusées sans planter", async () => {
  const r = await appeler("/api/connexion", { methode: "POST", corps: { email: { $gt: "" }, motDePasse: { $gt: "" } } });
  assert.equal(r.statut, 401);
});

test("connexion : identifiants corrects -> 200 et session valide (cas positif)", async () => {
  const r = await appeler("/api/connexion", { methode: "POST", corps: { email: "zoe@example.com", motDePasse: MDP } });
  assert.equal(r.statut, 200);
  const moi = await appeler("/api/moi", { cookie: cookieDe(r) });
  assert.equal(moi.json.utilisateur.email, "zoe@example.com");
});

test("connexion : ancien hachage (coût 10) remplacé par un coût 12 après connexion réussie", async () => {
  const bcrypt = require("bcryptjs");
  const u = faux.etat.utilisateurs[0];
  u.mot_de_passe_hash = await bcrypt.hash(MDP, 10);
  const r = await appeler("/api/connexion", { methode: "POST", corps: { email: "zoe@example.com", motDePasse: MDP } });
  assert.equal(r.statut, 200);
  assert.match(u.mot_de_passe_hash, /^\$2[aby]\$12\$/);
});

test("connexion : limiteur de force brute -> 429 après 10 essais sur le même e-mail", async () => {
  const statuts = [];
  for (let i = 0; i < 14; i++) {
    const r = await appeler("/api/connexion", { methode: "POST", corps: { email: "cible@example.com", motDePasse: "essai-numero-" + i } });
    statuts.push(r.statut);
    if (r.statut === 429) assert.ok(Number(r.entetes.get("retry-after")) > 0);
  }
  assert.equal(statuts.filter((s) => s === 401).length, 10);
  assert.ok(statuts.slice(10).every((s) => s === 429), JSON.stringify(statuts));
});

test("clés du limiteur anonymisées : aucune adresse e-mail ni IP en clair en base", () => {
  for (const cle of faux.etat.limites.keys()) {
    assert.doesNotMatch(cle, /@|127\.0\.0\.1/);
  }
});

/* ------------------------- Sessions falsifiées ------------------------ */

test("session : cookie forgé (ancienne clé publique, alg none, texte quelconque) -> refusé", async () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const forges = [
    jwt.sign({ id: "u_x", nom: "x", email: "x@x.fr" }, "greenfood-cle-de-developpement-a-ne-pas-utiliser-en-prod"),
    `${b64({ alg: "none" })}.${b64({ sub: "u_x", iss: "greenfood", aud: "greenfood-web" })}.`,
    "n'importe-quoi",
  ];
  for (const f of forges) {
    const r = await appeler("/api/mes-commandes", { cookie: `greenfood_session=${f}` });
    assert.equal(r.statut, 401);
  }
  const ok = await appeler("/api/mes-commandes", { cookie: cookieSession });
  assert.equal(ok.statut, 200); // cas positif
});

test("déconnexion : le cookie est effacé", async () => {
  const r = await appeler("/api/deconnexion", { methode: "POST", cookie: cookieSession });
  assert.equal(r.statut, 200);
  assert.ok(r.entetes.getSetCookie().some((c) => /greenfood_session=;/.test(c)));
});

/* -------------------------------- CSRF -------------------------------- */

test("CSRF : requête modifiante venant d'un autre site -> 403 ; du même site -> acceptée", async () => {
  const corps = { email: "zoe@example.com", motDePasse: MDP };
  const etranger = await appeler("/api/connexion", { methode: "POST", corps, entetes: { Origin: "https://evil.example" } });
  assert.equal(etranger.statut, 403);
  const croise = await appeler("/api/connexion", { methode: "POST", corps, entetes: { "Sec-Fetch-Site": "cross-site" } });
  assert.equal(croise.statut, 403);
  const memeSite = await appeler("/api/connexion", { methode: "POST", corps, entetes: { Origin: base } });
  assert.equal(memeSite.statut, 200);
});

/* ------------------------------ Commandes ----------------------------- */

const commander = (articles, cookie) =>
  appeler("/api/commandes", { methode: "POST", corps: { articles }, cookie });

test("commande : quantités négatives, nulles, décimales, textuelles ou énormes -> 400", async () => {
  const avant = faux.etat.commandes.length;
  for (const quantite of [-5, 0, 1.5, "2", 21, 1e9, null, [1]]) {
    const r = await commander([{ id: 1, quantite }]);
    assert.equal(r.statut, 400, `quantite=${JSON.stringify(quantite)}`);
  }
  assert.equal(faux.etat.commandes.length, avant);
});

test("commande : plat inconnu, panier vide, trop de lignes, format invalide -> 400", async () => {
  assert.equal((await commander([{ id: 999, quantite: 1 }])).statut, 400);
  assert.equal((await commander([{ id: "1", quantite: 1 }])).statut, 400);
  assert.equal((await commander([])).statut, 400);
  assert.equal((await commander(Array.from({ length: 21 }, () => ({ id: 1, quantite: 1 })))).statut, 400);
  assert.equal((await commander("pas un tableau")).statut, 400);
  assert.equal((await commander([null])).statut, 400);
});

test("commande : le total est calculé par le serveur ; les prix envoyés par le client sont ignorés", async () => {
  const r = await commander([
    { id: 1, quantite: 2, prix: 0.01, nom: "<script>" },
    { id: 1, quantite: 1 }, // doublon fusionné : 3 x 11,50
    { id: 9, quantite: 1 },
  ]);
  assert.equal(r.statut, 201);
  assert.equal(r.json.total, 40); // 3 x 11,50 + 5,50
  assert.match(r.json.numero, /^GF-[0-9A-F]{10}$/);
  const stockee = faux.etat.commandes.at(-1);
  assert.equal(stockee.articles.length, 2);
  assert.equal(stockee.articles[0].nom, "Bol Buddha quinoa");
  assert.equal(stockee.articles[0].prixUnitaire, 11.5);
});

test("commande : les numéros et identifiants ne sont pas devinables ni identiques", async () => {
  await commander([{ id: 3, quantite: 1 }]);
  await commander([{ id: 3, quantite: 1 }]);
  const [a, b] = faux.etat.commandes.slice(-2);
  assert.notEqual(a.numero, b.numero);
  assert.match(a.id, /^c_[0-9a-f]{24}$/);
});

test("commande : plafond de 30 commandes par heure et par adresse", async () => {
  let dernier;
  for (let i = 0; i < 40; i++) dernier = await commander([{ id: 3, quantite: 1 }]);
  assert.equal(dernier.statut, 429);
});

/* -------------------------------- Avis -------------------------------- */

test("avis : refusé sans connexion, note invalide refusée, commentaire nettoyé (cas positif)", async () => {
  const connexion = await appeler("/api/connexion", { methode: "POST", corps: { email: "zoe@example.com", motDePasse: MDP } });
  const cookie = cookieDe(connexion);
  const poster = (corps, c) => appeler("/api/produits/1/avis", { methode: "POST", corps, cookie: c });

  assert.equal((await poster({ note: 5 }, undefined)).statut, 401);
  for (const note of [0, 6, 3.5, "5", null]) {
    assert.equal((await poster({ note }, cookie)).statut, 400, `note=${JSON.stringify(note)}`);
  }
  const ok = await poster({ note: 4, commentaire: "Délicieux\u202e\u0000 !" + "z".repeat(600) }, cookie);
  assert.equal(ok.statut, 201);
  assert.equal(ok.json.commentaire.length <= 500, true);
  assert.doesNotMatch(ok.json.commentaire, /[\u202e\u0000]/);
  assert.equal(ok.json.nomUtilisateur, "<img src=x onerror=alert(1)>"); // nom relu en base, pas dans le jeton
});

test("produits : identifiant non numérique ou hors catalogue -> 404", async () => {
  for (const id of ["abc", "1e3", "0x1", "-1", "1.5", "99", "9".repeat(30)]) {
    assert.equal((await appeler(`/api/produits/${id}`)).statut, 404, id);
    assert.equal((await appeler(`/api/produits/${id}/avis`)).statut, 404, id);
  }
  assert.equal((await appeler("/api/produits/1")).statut, 200); // cas positif
});
