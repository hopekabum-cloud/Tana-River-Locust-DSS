
(() => {
  "use strict";

  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };

  const panel = (parent, id, heading, description) => {
    let root = document.getElementById(id);
    if (root) return root;

    root = el("div", undefined, "research-panel");
    root.id = id;
    root.append(
      el("h2", heading),
      el("p", description, "research-muted")
    );
    parent.appendChild(root);
    return root;
  };

  const table = (headers, rows) => {
    const t = el("table", undefined, "research-table");
    const thead = el("thead");
    const tr = el("tr");
    headers.forEach(h => tr.appendChild(el("th", h)));
    thead.appendChild(tr);
    t.appendChild(thead);

    const tbody = el("tbody");
    rows.forEach(row => {
      const r = el("tr");
      row.forEach(value => r.appendChild(el("td", String(value))));
      tbody.appendChild(r);
    });
    t.appendChild(tbody);
    return t;
  };

  const metricRows = (items) => items.map(item => [
    item.model,
    item.value.toFixed(3),
    item.pr_auc === undefined ? "—" : item.pr_auc.toFixed(3),
    item.tss === undefined ? "—" : item.tss.toFixed(3)
  ]);

  async function loadModel() {
    const section = document.getElementById("view-model");
    if (!section) return;

    const root = panel(
      section,
      "model-transparency-panel",
      "Model performance and transparency",
      "Historical Lower Tana DSS model. Metrics are presented according to their recorded source."
    );

    try {
      const [mr, ir] = await Promise.all([
        fetch("/api/model-details"),
        fetch("/api/model-importance")
      ]);
      if (!mr.ok || !ir.ok) throw new Error("Model metadata unavailable.");

      const m = await mr.json();
      const imp = await ir.json();

      root.appendChild(el("h3", "Final DSS predictor set"));
      root.appendChild(el("p", m.features.join(" · ")));

      root.appendChild(el("p",
        "Study area: " + m.study_area +
        " | Configuration: " + m.predictor_set,
        "research-muted"
      ));

      root.appendChild(el("h3", "Reported ROC-AUC metrics"));
      root.appendChild(table(
        ["Model", "ROC-AUC", "PR-AUC", "TSS"],
        metricRows(m.metrics_shown)
      ));

      root.appendChild(el("h3", "Test-file metrics"));
      root.appendChild(table(
        ["Model", "ROC-AUC", "PR-AUC", "TSS"],
        metricRows(m.test_file_metrics)
      ));

      const mismatch = el("div", undefined, "research-notice");
      mismatch.appendChild(el("strong", "Metadata reconciliation required"));
      mismatch.appendChild(el(
        "p",
        "The ensemble method is described as a geometric mean in the general model metadata, but the test-file ensemble label says arithmetic mean. The underlying model implementation must be checked before one method is declared definitive."
      ));
      root.appendChild(mismatch);

      root.appendChild(el("h3", "Final model feature-importance values"));
      root.appendChild(el("p",
        "Values are reproduced as supplied. Negative values are retained; the metadata does not specify enough detail to interpret them as ordinary positive contribution scores.",
        "research-muted"
      ));

      const features = m.features;
      const rf = imp.final_model.rf;
      const xgb = imp.final_model.xgb;

      root.appendChild(table(
        ["Predictor", "Random Forest", "XGBoost"],
        features.map(f => [
          f,
          Number(rf[f]).toFixed(4),
          Number(xgb[f]).toFixed(4)
        ])
      ));

      root.appendChild(el("h3", "Objective 1: broader environmental analysis"));
      root.appendChild(el(
        "p",
        "This is a separate analysis from the final four-predictor DSS model. Its importance values should not be mixed with the final model's values.",
        "research-muted"
      ));

      const obj = imp.objective1_no_wind;
      const vars = Object.keys(obj.rf);
      root.appendChild(table(
        ["Environmental factor", "Random Forest", "XGBoost"],
        vars.map(v => [
          v,
          Number(obj.rf[v]).toFixed(4),
          Number(obj.xgb[v]).toFixed(4)
        ])
      ));

    } catch (error) {
      root.appendChild(el("p", "Could not load model details: " + error.message));
    }
  }

  async function loadClimate() {
    const section = document.getElementById("view-climate");
    if (!section) return;

    const root = panel(
      section,
      "climate-transparency-panel",
      "Climate scenarios and future projections",
      "Climate-informed results for the existing Lower Tana study extent."
    );

    try {
      const [cr, pr] = await Promise.all([
        fetch("/api/climate-metadata"),
        fetch("/api/projections")
      ]);

      if (!cr.ok || !pr.ok) throw new Error("Climate metadata unavailable.");

      const c = await cr.json();
      const p = await pr.json();

      root.appendChild(el("div", undefined, "research-notice"));
      const note = root.lastChild;
      note.appendChild(el(
        "strong",
        "Important interpretation"
      ));
      note.appendChild(el(
        "p",
        p.note || "These are exploratory climate-informed suitability projections, not outbreak forecasts."
      ));

      root.appendChild(el("h3", "Climate data"));
      root.appendChild(el(
        "p",
        "Source: " + c.source +
        " | Resolution: " + c.resolution +
        " | Baseline: " + c.baseline
      ));

      root.appendChild(el("p",
        "Climate-variable summaries use " +
        c.models.length + " climate models."
      ));

      root.appendChild(el("h3", "Climate scenarios"));

      root.appendChild(table(
        ["Scenario", "Description"],
        Object.entries(c.scenarios).map(([key, value]) => [key.toUpperCase(), value])
      ));

      root.appendChild(el("h3", "Climate-variable changes"));

      const climateRows = [];
      Object.entries(c.variables).forEach(([variable, details]) => {
        Object.entries(details.results).forEach(([key, result]) => {
          climateRows.push([
            details.label,
            result.scenario.toUpperCase(),
            result.period,
            result.median + " " + details.unit,
            result.p10 + " to " + result.p90,
            result.n_models,
            result.models_same_direction
          ]);
        });
      });

      root.appendChild(table(
        ["Variable", "Scenario", "Period", "Median change", "P10–P90", "Models", "Same direction"],
        climateRows
      ));

      root.appendChild(el("h3", "Locust-suitability projections"));

      root.appendChild(el(
        "p",
        "This is a separate model from the historical four-predictor DSS model. It uses: " +
        p.model.predictors.join(", ") +
        ". Ensemble method recorded: " + p.model.ensemble + "."
      ));

      root.appendChild(el(
        "p",
        "Baseline: " + p.baseline_period +
        " | Climate models: " + p.n_models +
        " | Geographic extent: Lower Tana study area."
      ));

      root.appendChild(table(
        ["Scenario", "Projection period", "High/Very High area", "Model agreement"],
        Object.values(p.projections).map(item => [
          item.scenario.toUpperCase(),
          item.period.replaceAll("_", "–"),
          item.high_very_high_pct + "%",
          item.area_agree_two_thirds_pct === undefined
            ? "Not supplied"
            : item.area_agree_two_thirds_pct + "%"
        ])
      ));

      root.appendChild(el(
        "p",
        "Projection periods are multi-year periods, not annual predictions. The 2025–2040 period is an aggregate period and must not be displayed as separate yearly maps.",
        "research-notice"
      ));

      root.appendChild(el(
        "p",
        "The climate-variable summary periods (2021–2040 and 2041–2060) are different from the locust-suitability projection periods (2025–2032, 2033–2040 and 2025–2040).",
        "research-muted"
      ));

    } catch (error) {
      root.appendChild(el("p", "Could not load climate details: " + error.message));
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadModel();
    loadClimate();
  });
})();
