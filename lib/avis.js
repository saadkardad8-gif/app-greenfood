// lib/avis.js
const db = require("./db");

function mapLigne(ligne) {
  return {
    id: ligne.id,
    produitId: ligne.produit_id,
    utilisateurId: ligne.utilisateur_id,
    nomUtilisateur: ligne.nom_utilisateur,
    note: ligne.note,
    commentaire: ligne.commentaire,
    date: ligne.date,
  };
}

async function tousLesAvis() {
  await db.assurerSchema();
  const { rows } = await db.query("SELECT * FROM avis ORDER BY date DESC");
  return rows.map(mapLigne);
}

async function avisDuProduit(produitId) {
  await db.assurerSchema();
  const { rows } = await db.query(
    "SELECT * FROM avis WHERE produit_id = $1 ORDER BY date DESC",
    [produitId]
  );
  return rows.map(mapLigne);
}

async function moyenneDuProduit(produitId) {
  const avis = await avisDuProduit(produitId);
  if (avis.length === 0) return null;
  const somme = avis.reduce((s, a) => s + a.note, 0);
  return Math.round((somme / avis.length) * 10) / 10;
}

// Un avis par utilisateur et par produit : on met à jour s'il existe déjà
// (upsert géré par la base via la contrainte UNIQUE(produit_id, utilisateur_id)).
async function enregistrerAvis({ produitId, utilisateurId, nomUtilisateur, note, commentaire }) {
  await db.assurerSchema();
  const id = "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const { rows } = await db.query(
    `INSERT INTO avis (id, produit_id, utilisateur_id, nom_utilisateur, note, commentaire)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (produit_id, utilisateur_id)
     DO UPDATE SET note = EXCLUDED.note,
                   commentaire = EXCLUDED.commentaire,
                   nom_utilisateur = EXCLUDED.nom_utilisateur,
                   date = now()
     RETURNING *`,
    [id, produitId, utilisateurId, nomUtilisateur, note, commentaire]
  );
  return mapLigne(rows[0]);
}

module.exports = { tousLesAvis, avisDuProduit, moyenneDuProduit, enregistrerAvis };
