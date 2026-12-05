// public/outils.js
// Fonctions partagées par toutes les pages. À charger avant les autres scripts.

// Échappe TOUT texte inséré dans du HTML (contenu ET attributs : les guillemets
// sont aussi neutralisés). Toute donnée qui ne vient pas de ce fichier — nom d'un
// utilisateur, commentaire, contenu du localStorage, réponse du serveur — doit
// passer par cette fonction avant d'être placée dans un innerHTML.
function echapperHtml(texte) {
  return String(texte == null ? "" : texte).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

const formatPrix = (n) =>
  Number(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
