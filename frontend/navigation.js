(() => {
  const pageNames = {
    overview: "Обзор",
    habits: "Привычки",
    goals: "Цели на год",
    focus: "Фокус и время"
  };

  function initNavigation() {
    const links = Array.from(document.querySelectorAll(".side-nav .nav-link[href^='#']"));
    const heading = document.querySelector(".topbar-path strong");
    const total = document.getElementById("totalHabits");
    const remaining = document.getElementById("remaining");
    const daysNode = document.getElementById("newYearDays");
    const habitsLeftNode = document.getElementById("countdownHabitsLeft");

    function currentPage() {
      const hash = location.hash.replace("#", "");
      return Object.prototype.hasOwnProperty.call(pageNames, hash) ? hash : "overview";
    }

    function showPage(page) {
      document.body.dataset.page = page;
      links.forEach(link => {
        const active = link.getAttribute("href") === "#" + page;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
      if (heading) heading.textContent = pageNames[page];
      window.scrollTo({ top: 0, behavior: "auto" });
    }

    links.forEach(link => link.addEventListener("click", event => {
      const page = link.getAttribute("href").slice(1);
      if (!pageNames[page]) return;
      event.preventDefault();
      if (location.hash !== "#" + page) history.pushState(null, "", "#" + page);
      showPage(page);
    }));
    window.addEventListener("hashchange", () => showPage(currentPage()));
    window.addEventListener("popstate", () => showPage(currentPage()));

    function updateCountdown() {
      const now = new Date();
      const nextNewYear = new Date(now.getFullYear() + 1, 0, 1);
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const days = Math.max(0, Math.ceil((nextNewYear - today) / 86400000));
      if (daysNode) daysNode.textContent = String(days);
    }

    function updateHabitCount() {
      if (habitsLeftNode && remaining) habitsLeftNode.textContent = remaining.textContent.trim() || "0";
    }

    updateCountdown();
    updateHabitCount();
    window.setInterval(updateCountdown, 60000);
    if (remaining) new MutationObserver(updateHabitCount).observe(remaining, { childList: true, characterData: true, subtree: true });
    if (total) new MutationObserver(updateHabitCount).observe(total, { childList: true, characterData: true, subtree: true });
    showPage(currentPage());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initNavigation);
  else initNavigation();
})();