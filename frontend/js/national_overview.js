
"use strict";

window.initNationalOverview = async function () {
  const mapElement = document.getElementById("national-map");
  const select = document.getElementById("national-county");
  const info = document.getElementById("national-county-info");

  if (!mapElement || !select || !info) return;

  if (window._kenyaNationalMap) {
    setTimeout(() => window._kenyaNationalMap.invalidateSize(), 80);
    return;
  }

  info.innerHTML = "<p>Loading county boundaries…</p>";

  try {
    const [countyResponse, basinResponse] = await Promise.all([
      fetch("/api/counties"),
      fetch("/api/boundary")
    ]);

    if (!countyResponse.ok) throw new Error("County boundary API unavailable.");
    if (!basinResponse.ok) throw new Error("Lower Tana boundary unavailable.");

    const counties = await countyResponse.json();
    const basin = await basinResponse.json();

    if (!counties.features || counties.features.length !== 47) {
      throw new Error("The county dataset did not contain 47 features.");
    }

    const map = L.map("national-map", { zoomControl: true });

    const light = L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
      { maxZoom: 18, attribution: "&copy; OpenStreetMap &copy; CARTO" }
    );

    const osm = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }
    );

    const satellite = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, attribution: "Imagery &copy; Esri" }
    );

    light.addTo(map);

    let selectedLayer = null;

    const normalStyle = {
      color: "#66745d",
      weight: 1.2,
      opacity: 0.9,
      fillColor: "#dce4d5",
      fillOpacity: 0.24
    };

    const selectedStyle = {
      color: "#8b642c",
      weight: 3,
      fillColor: "#d7bd8a",
      fillOpacity: 0.42
    };

    function showCounty(feature, layer) {
      const name = feature.properties.county_name;
      layer.bindPopup(
        `<strong>${name} County</strong><br>` +
        `Administrative boundary only.<br>` +
        `National risk data is not yet validated here.`
      );

      layer.on("click", () => chooseCounty(name, layer, true));
    }

    const countyLayer = L.geoJSON(counties, {
      style: () => normalStyle,
      onEachFeature: showCounty
    }).addTo(map);

    const basinLayer = L.geoJSON(basin, {
      style: {
        color: "#a46d28",
        weight: 3,
        dashArray: "7 5",
        fillColor: "#d8b77b",
        fillOpacity: 0.12
      },
      interactive: false
    }).addTo(map);

    L.control.layers(
      {
        "Light map": light,
        "OpenStreetMap": osm,
        "Satellite": satellite
      },
      {
        "County boundaries": countyLayer,
        "Lower Tana research boundary": basinLayer
      },
      { collapsed: true }
    ).addTo(map);

    L.control.scale({ imperial: false }).addTo(map);

    const legend = L.control({ position: "bottomright" });
    legend.onAdd = function () {
      const div = L.DomUtil.create("div", "national-legend");
      div.innerHTML =
        '<b>Map key</b>' +
        '<div><span class="legend-county"></span> County boundary</div>' +
        '<div><span class="legend-lower"></span> Lower Tana research boundary</div>';
      return div;
    };
    legend.addTo(map);

    map.fitBounds(countyLayer.getBounds(), { padding: [15, 15] });

    const countyFeatures = counties.features.slice().sort((a, b) =>
      a.properties.county_name.localeCompare(b.properties.county_name)
    );

    countyFeatures.forEach(feature => {
      const name = feature.properties.county_name;
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      select.appendChild(option);
    });

    function chooseCounty(name, layer, openPopup) {
      const feature = countyFeatures.find(
        f => f.properties.county_name === name
      );
      if (!feature) return;

      if (selectedLayer) selectedLayer.setStyle(normalStyle);

      const target = layer || countyLayer.getLayers().find(
        l => l.feature.properties.county_name === name
      );

      if (target) {
        target.setStyle(selectedStyle);
        selectedLayer = target;
        map.fitBounds(target.getBounds(), { padding: [25, 25], maxZoom: 9 });
        if (openPopup) target.openPopup();
      }

      select.value = name;

      info.innerHTML = "";
      const heading = document.createElement("h3");
      heading.textContent = name + " County";

      const geography = document.createElement("p");
      geography.textContent =
        "County administrative geography is available for exploration.";

      const status = document.createElement("p");
      status.className = "coverage-status";
      status.textContent =
        "Risk-data status: National risk predictions have not yet been " +
        "validated for this county. Existing risk layers remain limited " +
        "to the displayed Lower Tana research boundary.";

      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = "Return to Kenya overview";
      button.addEventListener("click", () => {
        select.value = "";
        if (selectedLayer) selectedLayer.setStyle(normalStyle);
        selectedLayer = null;
        info.innerHTML =
          "<h3>Kenya</h3><p>Select a county on the map or from the list.</p>";
        map.fitBounds(countyLayer.getBounds(), { padding: [15, 15] });
      });

      info.append(heading, geography, status, button);
    }

    select.addEventListener("change", () => {
      if (!select.value) {
        if (selectedLayer) selectedLayer.setStyle(normalStyle);
        selectedLayer = null;
        info.innerHTML =
          "<h3>Kenya</h3><p>Select a county on the map or from the list.</p>";
        map.fitBounds(countyLayer.getBounds(), { padding: [15, 15] });
        return;
      }
      chooseCounty(select.value, null, false);
    });

    window._kenyaNationalMap = map;
    window._kenyaCountyLayer = countyLayer;

    info.innerHTML =
      "<h3>Kenya</h3>" +
      "<p>All 47 county boundaries have loaded. Select a county to zoom in.</p>";

    setTimeout(() => map.invalidateSize(), 100);

  } catch (error) {
    info.innerHTML = "";
    const message = document.createElement("p");
    message.className = "error";
    message.textContent =
      "The national overview could not load: " + error.message;
    info.appendChild(message);
    console.error("National overview:", error);
  }
};
