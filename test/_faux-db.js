// test/_faux-db.js
// Base de données en mémoire qui imite les seules requêtes utilisées par
// l'application : les tests tournent donc sans Postgres ni réseau.
function creerFauxDb() {
  const etat = { utilisateurs: [], commandes: [], avis: [], limites: new Map() };

  async function query(texte, v = []) {
    const t = texte.replace(/\s+/g, " ").trim();

    if (t.startsWith("INSERT INTO limites")) {
      const cle = `${v[0]}|${v[1]}`;
      const compte = (etat.limites.get(cle) || 0) + 1;
      etat.limites.set(cle, compte);
      return { rows: [{ compte }] };
    }
    if (t.startsWith("DELETE FROM limites")) return { rows: [] };

    if (t === "SELECT * FROM utilisateurs WHERE email = $1") {
      return { rows: etat.utilisateurs.filter((u) => u.email === v[0]) };
    }
    if (t === "SELECT * FROM utilisateurs WHERE id = $1") {
      return { rows: etat.utilisateurs.filter((u) => u.id === v[0]) };
    }
    if (t.startsWith("INSERT INTO utilisateurs")) {
      if (etat.utilisateurs.some((u) => u.email === v[2])) {
        const err = new Error("duplicate key");
        err.code = "23505";
        throw err;
      }
      etat.utilisateurs.push({
        id: v[0], nom: v[1], email: v[2], mot_de_passe_hash: v[3], date_creation: new Date().toISOString(),
      });
      return { rows: [] };
    }
    if (t.startsWith("UPDATE utilisateurs SET mot_de_passe_hash")) {
      const u = etat.utilisateurs.find((x) => x.id === v[1]);
      if (u) u.mot_de_passe_hash = v[0];
      return { rows: [] };
    }

    if (t.startsWith("INSERT INTO commandes")) {
      etat.commandes.push({
        id: v[0], numero: v[1], utilisateur_id: v[2], articles: JSON.parse(v[3]), total: v[4], date: v[5],
      });
      return { rows: [] };
    }
    if (t.startsWith("SELECT * FROM commandes WHERE utilisateur_id")) {
      return { rows: etat.commandes.filter((c) => c.utilisateur_id === v[0]) };
    }

    if (t.startsWith("SELECT * FROM avis WHERE produit_id")) {
      return { rows: etat.avis.filter((a) => a.produit_id === v[0]) };
    }
    if (t.startsWith("INSERT INTO avis")) {
      const ligne = {
        id: v[0], produit_id: v[1], utilisateur_id: v[2], nom_utilisateur: v[3],
        note: v[4], commentaire: v[5], date: new Date().toISOString(),
      };
      const i = etat.avis.findIndex((a) => a.produit_id === v[1] && a.utilisateur_id === v[2]);
      if (i >= 0) etat.avis[i] = ligne; else etat.avis.push(ligne);
      return { rows: [ligne] };
    }
    throw new Error("Requête non prévue dans le faux db : " + t);
  }

  return { etat, module: { query, assurerSchema: async () => {}, pool: null, hoteLocal: () => true } };
}

// Remplace lib/db.js par la fausse base AVANT que l'application soit chargée.
function installerFauxDb() {
  const faux = creerFauxDb();
  const chemin = require.resolve("../lib/db");
  require.cache[chemin] = { id: chemin, filename: chemin, loaded: true, exports: faux.module };
  return faux;
}

module.exports = { installerFauxDb };
