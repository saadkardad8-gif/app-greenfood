// lib/commandes.js
const db = require("./db");

function mapLigne(ligne) {
  return {
    id: ligne.id,
    numero: ligne.numero,
    utilisateurId: ligne.utilisateur_id,
    articles: ligne.articles,
    total: Number(ligne.total),
    date: ligne.date,
  };
}

async function toutesLesCommandes() {
  await db.assurerSchema();
  const { rows } = await db.query("SELECT * FROM commandes ORDER BY date DESC");
  return rows.map(mapLigne);
}

async function commandesDe(utilisateurId) {
  await db.assurerSchema();
  const { rows } = await db.query(
    "SELECT * FROM commandes WHERE utilisateur_id = $1 ORDER BY date DESC",
    [utilisateurId]
  );
  return rows.map(mapLigne);
}

async function ajouterCommande(commande) {
  await db.assurerSchema();
  await db.query(
    `INSERT INTO commandes (id, numero, utilisateur_id, articles, total, date)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      commande.id,
      commande.numero,
      commande.utilisateurId || null,
      JSON.stringify(commande.articles),
      commande.total,
      commande.date,
    ]
  );
  return commande;
}

module.exports = { toutesLesCommandes, commandesDe, ajouterCommande };
