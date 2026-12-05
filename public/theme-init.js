// public/theme-init.js
// Applique le thème (clair/sombre) avant l'affichage de la page, pour éviter un
// flash du mauvais thème. Fichier externe (et non un script inline) afin que la
// politique de sécurité du contenu (CSP) puisse interdire tout script inline.
(function () {
  try {
    var pref = localStorage.getItem("greenfood-theme");
    if (pref !== "dark" && pref !== "light") pref = null;
    var systeme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", pref || systeme);
  } catch (err) {
    document.documentElement.setAttribute("data-theme", "light");
  }
})();
