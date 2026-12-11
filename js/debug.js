const debugState = { enabled: new URLSearchParams(location.search).has("debug"), hitboxes: false, godMode: false };

if (debugState.enabled) {
  document.addEventListener("DOMContentLoaded", () => {
    const panel = document.createElement("aside");
    panel.style.cssText = "position:fixed;top:10px;right:10px;z-index:9999;padding:8px;background:rgba(15,12,22,.82);color:#fff;font:12px sans-serif;border:1px solid rgba(255,255,255,.25);border-radius:6px;display:grid;gap:6px";

    const addCheckbox = (labelText, stateKey) => {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = debugState[stateKey];
      checkbox.addEventListener("change", () => { debugState[stateKey] = checkbox.checked; });
      label.append(checkbox, document.createTextNode(` ${labelText}`));
      panel.appendChild(label);
    };

    const isRunActive = () => typeof gameRunning !== "undefined" && gameRunning &&
      document.getElementById("gameOver").style.display !== "flex";

    const advanceFloor = (targetFloor) => {
      if (!isRunActive()) return;
      abilitySelecting = false;
      shopSelecting = false;
      eventSelecting = false;
      routeSelecting = false;
      abilityOverlay.style.display = "none";
      shopOverlay.style.display = "none";
      eventOverlay.style.display = "none";
      routeOverlay.style.display = "none";
      floorCountdownActive = false;
      countdownToShop = false;
      countdownToEvent = false;
      floorCountdown.style.display = "none";
      if (targetFloor !== undefined) floor = targetFloor - 1;
      nextFloor();
    };

    const addButton = (label, action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => {
        if (isRunActive()) action();
      });
      panel.appendChild(button);
    };

    addCheckbox("히트박스", "hitboxes");
    addCheckbox("무적", "godMode");
    addButton("다음 층", () => advanceFloor());
    addButton("보스 층", () => advanceFloor(floor + (5 - floor % 5)));
    addButton("골드 +500", () => { gold += 500; updateUI(); });
    addButton("영혼 파편 +100", () => { metaProgress.soulShards += 100; saveMetaProgress(); });

    document.body.appendChild(panel);
  });
}
