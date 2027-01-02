"use strict";
(async function () {
  const d = await (await fetch("/api/national")).json();
  const select = document.getElementById("nat-model");
  const years = Array.from({ length: 23 }, (_, i) => 2018 + i);
  const colours = { Historical: "#1b7837", "SSP2-4.5": "#d98c00", "SSP5-8.5": "#c0392b" };
  let chart;
  function draw() {
    const k = Number(select.value);
    const datasets = Object.keys(colours).map((name) => ({
      label: name, borderColor: colours[name], backgroundColor: colours[name],
      data: years.map((y) => { const r = d.rows.find((x) => x[0] === name && x[1] === y); return r ? r[k] : null; })
    }));
    if (chart) chart.destroy();
    chart = new Chart(document.getElementById("nat-chart"), {
      type: "line", data: { labels: years, datasets },
      options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, title: { display: true, text: "Mean score" } } } }
    });
  }
  select.addEventListener("change", draw);
  document.getElementById("nat-valid").innerHTML = "<tr><th>Model</th><th>ROC-AUC</th><th>Average precision</th><th>Brier</th></tr>" +
    Object.entries(d.validation).map(([m, v]) => `<tr><td>${m}</td><td>${v.ROC_AUC}</td><td>${v.Average_Precision}</td><td>${v.Brier_Score}</td></tr>`).join("");
  draw();
})();
