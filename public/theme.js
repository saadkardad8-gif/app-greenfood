// public/theme.js
// Bascule du mode sombre (la détection/application initiale se fait en
// inline dans le <head> de chaque page pour éviter un flash du mauvais thème).
(function () {
  function mettreAJourIcone(theme) {
    const bouton = document.getElementById("bouton-theme");
    if (!bouton) return;
    bouton.textContent = theme === "dark" ? "☀️" : "🌙";
    bouton.setAttribute(
      "aria-label",
      theme === "dark" ? "Activer le thème clair" : "Activer le thème sombre"
    );
  }

  function basculer() {
    const actuel = document.documentElement.getAttribute("data-theme");
    const nouveau = actuel === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nouveau);
    try {
      localStorage.setItem("greenfood-theme", nouveau);
    } catch (err) {
      // Stockage indisponible : le choix ne sera pas mémorisé, tant pis.
    }
    mettreAJourIcone(nouveau);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const bouton = document.getElementById("bouton-theme");
    if (!bouton) return;
    mettreAJourIcone(document.documentElement.getAttribute("data-theme"));
    bouton.addEventListener("click", basculer);
  });
})();
