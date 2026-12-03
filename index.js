

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;


const produits = [
  { id: 1, nom: "Bol Buddha quinoa",   categorie: "bols",     prix: 11.5, emoji: "", saison: true,  desc: "Quinoa, pois chiches rôtis, avocat, sauce tahini citron." },
  { id: 2, nom: "Velouté de courge",   categorie: "soupes",   prix: 7.9,  emoji: "", saison: true,  desc: "Courge butternut, lait de coco, graines de courge toastées." },
  { id: 3, nom: "Wrap falafel",        categorie: "wraps",    prix: 9.5,  emoji: "", saison: false, desc: "Falafels maison, crudités croquantes, sauce yaourt-menthe." },
  { id: 4, nom: "Salade kale & figue", categorie: "salades",  prix: 10.9, emoji: "", saison: true,  desc: "Kale massé, figues fraîches, noix, vinaigrette au miel." },
  { id: 5, nom: "Bol poke tofu",       categorie: "bols",     prix: 12.5, emoji: "", saison: false, desc: "Riz vinaigré, tofu mariné, edamame, mangue, sésame noir." },
  { id: 6, nom: "Soupe miso verte",    categorie: "soupes",   prix: 6.9,  emoji: "", saison: false, desc: "Miso blanc, épinards, champignons shiitaké, algues wakamé." },
  { id: 7, nom: "Wrap saumon-avocat",  categorie: "wraps",    prix: 11.9, emoji: "", saison: false, desc: "Saumon fumé, avocat, concombre, fromage frais aux herbes." },
  { id: 8, nom: "Salade de saison",    categorie: "salades",  prix: 9.9,  emoji: "", saison: true,  desc: "Jeunes pousses, fraises, chèvre frais, amandes effilées." },
  { id: 9, nom: "Jus vert détox",      categorie: "boissons", prix: 5.5,  emoji: "", saison: true,  desc: "Pomme, concombre, céleri, gingembre, citron vert pressés à froid." },
  { id: 10, nom: "Smoothie baies",     categorie: "boissons", prix: 5.9,  emoji: "", saison: false, desc: "Myrtilles, framboises, banane, lait d'avoine, graines de chia." },
];


app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/produits", (req, res) => {
  const { cat } = req.query;
  const resultat = cat && cat !== "tous"
    ? produits.filter((p) => p.categorie === cat)
    : produits;
  res.json(resultat);
});


app.post("/api/commandes", (req, res) => {
  const { articles } = req.body || {};
  if (!Array.isArray(articles) || articles.length === 0) {
    return res.status(400).json({ erreur: "Le panier est vide." });
  }
  const total = articles.reduce((somme, a) => {
    const produit = produits.find((p) => p.id === a.id);
    return produit ? somme + produit.prix * (a.quantite || 1) : somme;
  }, 0);
  res.status(201).json({
    numero: "GF-" + Date.now().toString().slice(-6),
    total: Number(total.toFixed(2)),
    message: "Commande reçue ! Vos plats arrivent bientôt. 🌱",
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(` GreenFood en ligne sur http://localhost:${PORT}`);
  });
}

module.exports = app;