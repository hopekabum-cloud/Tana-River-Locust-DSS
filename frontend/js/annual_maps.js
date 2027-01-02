"use strict";
let natMap = null, natGroup = null;
const NAT_COL = ["#1a9641", "#a6d96a", "#fee08b", "#fdae61", "#d7191c"];
const NAT_NAMES = ["Very Low", "Low", "Moderate", "High", "Very High"];
function initYearList(prefix) {
  const scen = document.getElementById(`${prefix}-scen`), year = document.getElementById(`${prefix}-year`);
  const fill = () => {
    const past = scen.value === "historical", first = past ? 2018 : 2025;
    year.innerHTML = "";
    for (let y = first; y <= (past ? 2024 : 2040); y++) year.add(new Option(y, y));
  };
  if (!year.options.length) { fill(); scen.addEventListener("change", () => { fill(); if (prefix === "nat") drawAnnual(); }); }
}
async function drawAnnual() {
  const get = (id) => document.getElementById(id).value;
  const layer = get("nat-layer");
  const d = await (await fetch(`/api/national/${get("nat-scen")}/${get("nat-year")}`)).json();
  natGroup.clearLayers();
  d.c.forEach((c, i) => {
    if (!c) return;
    const row = Math.floor(i / d.width), col = i % d.width, score = d.e[i];
    const colour = layer === "c" ? NAT_COL[c - 1] : NAT_COL[Math.min(4, Math.floor(score * 5))];
    const north = d.top - row * d.res, west = d.left + col * d.res;
    L.rectangle([[north - d.res, west], [north, west + d.res]], { stroke: false, fillColor: colour, fillOpacity: 0.75 })
      .bindPopup(`Risk class: ${NAT_NAMES[c - 1]}<br>Ensemble score: ${score}`).addTo(natGroup);
  });
  const names = layer === "c" ? NAT_NAMES : ["0–0.2", "0.2–0.4", "0.4–0.6", "0.6–0.8", "0.8–1"];
  document.getElementById("nat-key").innerHTML = names.map((n, k) => `<span class="sw" style="background:${NAT_COL[k]}"></span> ${n}`).join(" &nbsp; ");
}
function renderAnnual() {
  initYearList("nat");
  if (!natMap) {
    natMap = L.map("nat-map").setView([0.4, 37.9], 6);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap contributors" }).addTo(natMap);
    natGroup = L.layerGroup().addTo(natMap);
    ["nat-year", "nat-layer"].forEach((id) => document.getElementById(id).addEventListener("change", drawAnnual));
  }
  setTimeout(() => natMap.invalidateSize(), 80);
  drawAnnual();
}
