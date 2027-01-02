"use strict";

let farmMap = null;
let farmDrawing = false;
let farmPoints = [];
let farmPreview = null;
let farmPolygon = null;
let farmMarker = null;
let farmInitialised = false;
let farmYears = [];
const FARM_COUNTIES = ["Baringo","Bomet","Bungoma","Busia","Elgeyo-Marakwet","Embu","Garissa","Homa Bay","Isiolo","Kajiado","Kakamega","Kericho","Kiambu","Kilifi","Kirinyaga","Kisii","Kisumu","Kitui","Kwale","Laikipia","Lamu","Machakos","Makueni","Mandera","Marsabit","Meru","Migori","Mombasa","Murang'a","Nairobi","Nakuru","Nandi","Narok","Nyamira","Nyandarua","Nyeri","Samburu","Siaya","Taita-Taveta","Tana River","Tharaka-Nithi","Trans Nzoia","Turkana","Uasin Gishu","Vihiga","Wajir","West Pokot"];
const farmEl = (id) => document.getElementById(id);

function initFarmAssessment(years) {
  if (!farmInitialised) {
    farmYears = years || [];
    const county = farmEl("farm-county");
    FARM_COUNTIES.forEach((name) => county.add(new Option(name, name)));
    const yearSelect = farmEl("farm-year");
    farmYears.forEach((year) => yearSelect.add(new Option(String(year), String(year))));
    if (farmYears.length) yearSelect.value = String(farmYears[farmYears.length - 1]);
    farmEl("farm-draw").addEventListener("click", startFarmDrawing);
    farmEl("farm-finish").addEventListener("click", finishFarmDrawing);
    farmEl("farm-undo").addEventListener("click", undoFarmPoint);
    farmEl("farm-clear").addEventListener("click", clearFarm);
    farmEl("farm-assess").addEventListener("click", assessFarm);
    farmEl("farm-upload").addEventListener("change", importFarmBoundary);
    farmEl("farm-search-btn").addEventListener("click", () => searchFarmPlace(farmEl("farm-search").value));
    farmEl("farm-search").addEventListener("keydown", (e) => { if (e.key === "Enter") searchFarmPlace(farmEl("farm-search").value); });
    county.addEventListener("change", () => { if (county.value) searchFarmPlace(`${county.value} County, Kenya`); });
    farmInitialised = true;
  }
  if (!farmMap) createFarmMap();
  setTimeout(() => farmMap.invalidateSize(), 80);
}

function createFarmMap() {
  farmMap = L.map("farm-map", { zoomControl: true, doubleClickZoom: false }).setView([0.2, 37.9], 6);
  const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" });
  const satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery &copy; Esri" });
  osm.addTo(farmMap);
  L.control.layers({ "OpenStreetMap": osm, "Satellite imagery": satellite }, {}, { position: "topright" }).addTo(farmMap);
  L.control.scale({ imperial: false }).addTo(farmMap);
  farmMap.on("click", (e) => { if (farmDrawing) addFarmPoint(e.latlng); });
  farmMap.on("dblclick", (e) => { if (farmDrawing && farmPoints.length >= 3) { L.DomEvent.stop(e); finishFarmDrawing(); } });
}


// Approximate geodesic polygon area in square kilometres.
// Supports Polygon, MultiPolygon and interior rings.
function farmRingAreaKm2(ring) {
  const R = 6371.0088;
  if (!ring || ring.length < 4) return 0;
  let total = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1];
    const lon1 = a[0] * Math.PI / 180;
    const lon2 = b[0] * Math.PI / 180;
    const lat1 = a[1] * Math.PI / 180;
    const lat2 = b[1] * Math.PI / 180;
    total += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
  }
  return Math.abs(total * R * R / 2);
}

function farmGeometryAreaKm2(geometry) {
  if (!geometry) return 0;
  const polygons = geometry.type === "Polygon"
    ? [geometry.coordinates]
    : geometry.type === "MultiPolygon"
      ? geometry.coordinates
      : [];

  let total = 0;
  polygons.forEach(rings => {
    if (!rings || !rings.length) return;
    total += farmRingAreaKm2(rings[0]);
    rings.slice(1).forEach(hole => {
      total -= farmRingAreaKm2(hole);
    });
  });
  return Math.max(0, total);
}

function farmAreaLabel(geometry) {
  const area = farmGeometryAreaKm2(geometry);
  if (!Number.isFinite(area)) return "Area unavailable";
  return area.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + " km² (approx.)";
}

// Convert KML Polygon elements into GeoJSON geometry.
function parseFarmKML(kmlText) {
  const xml = new DOMParser().parseFromString(kmlText, "application/xml");
  if (xml.querySelector("parsererror")) {
    throw new Error("The KML file could not be read.");
  }

  const polygons = Array.from(
    xml.getElementsByTagNameNS("*", "Polygon")
  );

  if (!polygons.length) {
    throw new Error("No polygon boundary was found in this KML file.");
  }

  function readCoordinates(element) {
    const text = element?.textContent?.trim();
    if (!text) return [];

    return text.split(/\s+/).map(tuple => {
      const values = tuple.split(",").map(Number);
      if (values.length < 2 ||
          !Number.isFinite(values[0]) ||
          !Number.isFinite(values[1])) {
        throw new Error("The KML contains invalid coordinates.");
      }
      return [values[0], values[1]];
    });
  }

  const result = [];

  polygons.forEach(poly => {
    const outer = poly.getElementsByTagNameNS("*", "outerBoundaryIs")[0];
    const outerCoords = outer?.getElementsByTagNameNS("*", "coordinates")[0];

    if (!outerCoords) return;

    const rings = [readCoordinates(outerCoords)];

    Array.from(poly.getElementsByTagNameNS("*", "innerBoundaryIs"))
      .forEach(inner => {
        const coords = inner.getElementsByTagNameNS("*", "coordinates")[0];
        if (coords) rings.push(readCoordinates(coords));
      });

    rings.forEach(ring => {
      if (ring.length < 3) {
        throw new Error("A KML polygon has fewer than three boundary points.");
      }
      const first = ring[0], last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([...first]);
      }
    });

    result.push(rings);
  });

  if (!result.length) {
    throw new Error("No valid KML polygon geometry was found.");
  }

  return result.length === 1
    ? { type: "Polygon", coordinates: result[0] }
    : { type: "MultiPolygon", coordinates: result };
}

function farmStatus(message) { farmEl("farm-map-status").textContent = message; }
function startFarmDrawing() {
  clearFarm(false);
  farmDrawing = true;
  farmEl("farm-draw").disabled = true;
  farmEl("farm-finish").disabled = true;
  farmEl("farm-undo").disabled = true;
  farmMap.getContainer().style.cursor = "crosshair";
  farmStatus("Drawing mode is on. Click the map to add at least three boundary points, then select Finish boundary. Double-click also finishes.");
}
function addFarmPoint(latlng) {
  farmPoints.push([latlng.lng, latlng.lat]);
  if (farmPreview) farmMap.removeLayer(farmPreview);
  if (farmPolygon) { farmMap.removeLayer(farmPolygon); farmPolygon = null; }
  const latlngs = farmPoints.map((p) => [p[1], p[0]]);
  farmPreview = L.polyline(latlngs, { color: "#d18b26", weight: 3, dashArray: "6 5" }).addTo(farmMap);
  farmEl("farm-undo").disabled = farmPoints.length === 0;
  farmEl("farm-finish").disabled = farmPoints.length < 3;
  farmStatus(`${farmPoints.length} boundary point(s) added. Add more points or finish the boundary.`);
}
function undoFarmPoint() {
  if (!farmPoints.length) return;
  farmPoints.pop();
  if (farmPreview) farmMap.removeLayer(farmPreview);
  farmPreview = null;
  if (farmPoints.length) farmPreview = L.polyline(farmPoints.map((p) => [p[1], p[0]]), { color: "#d18b26", weight: 3, dashArray: "6 5" }).addTo(farmMap);
  farmEl("farm-undo").disabled = farmPoints.length === 0;
  farmEl("farm-finish").disabled = farmPoints.length < 3;
  farmStatus(`${farmPoints.length} boundary point(s) remain.`);
}
function finishFarmDrawing() {
  if (farmPoints.length < 3) return;
  farmDrawing = false;
  farmMap.getContainer().style.cursor = "";
  if (farmPreview) farmMap.removeLayer(farmPreview);
  farmPreview = null;
  farmPolygon = L.polygon(farmPoints.map((p) => [p[1], p[0]]), { color: "#315d42", weight: 3, fillColor: "#8cae83", fillOpacity: 0.22 }).addTo(farmMap);
  farmMap.fitBounds(farmPolygon.getBounds(), { padding: [20, 20] });
  farmEl("farm-draw").disabled = false;
  farmEl("farm-finish").disabled = true;
  farmEl("farm-undo").disabled = true;
  farmEl("farm-assess").disabled = false;
  farmStatus(`Boundary ready (${farmPoints.length} vertices). Approximate area: ${farmAreaLabel(currentFarmGeometry())}. Select Assess selected area to check available research coverage.`);
}
function clearFarm(showMessage = true) {
  farmDrawing = false;
  farmPoints = [];
  [farmPreview, farmPolygon, farmMarker].forEach((layer) => { if (layer && farmMap && farmMap.hasLayer(layer)) farmMap.removeLayer(layer); });
  farmPreview = farmPolygon = farmMarker = null;
  if (farmMap) farmMap.getContainer().style.cursor = "";
  farmEl("farm-draw").disabled = false;
  farmEl("farm-finish").disabled = true;
  farmEl("farm-undo").disabled = true;
  farmEl("farm-assess").disabled = true;
  farmEl("farm-results").innerHTML = '<p class="small">Draw or upload a polygon to begin.</p>';
  if (showMessage) farmStatus("Boundary cleared. Select a county or search for a location, then start drawing.");
}
function currentFarmGeometry() {
  if (!farmPolygon) return null;
  if (!farmPoints.length) return farmPolygon.toGeoJSON().features[0].geometry; // uploaded boundary
  const ring = farmPoints.map((p) => [p[0], p[1]]);
  if (ring.length) ring.push([...ring[0]]);
  return { type: "Polygon", coordinates: [ring] };
}
function setImportedGeometry(geometry) {
  if (!geometry || !["Polygon", "MultiPolygon"].includes(geometry.type)) throw new Error("Upload a GeoJSON Polygon or MultiPolygon.");
  clearFarm(false);
  const feature = L.geoJSON({ type: "Feature", properties: {}, geometry }, { style: { color: "#315d42", weight: 3, fillColor: "#8cae83", fillOpacity: 0.22 } });
  farmPolygon = feature.addTo(farmMap);
  farmPoints = [];
  const layer = feature.getLayers()[0];
  farmMap.fitBounds(layer.getBounds(), { padding: [20, 20] });
  farmEl("farm-assess").disabled = false;
  farmStatus(`Boundary loaded. Approximate area: ${farmAreaLabel(geometry)}. Select Assess selected area to check available research coverage.`);
}

async function importFarmBoundary(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  try {
    let geometry;
    const extension = file.name.split(".").pop().toLowerCase();

    if (extension === "kml") {
      geometry = parseFarmKML(await file.text());
    } else {
      const data = JSON.parse(await file.text());

      if (data.type === "Feature") {
        geometry = data.geometry;
      } else if (data.type === "FeatureCollection") {
        const features = (data.features || []).filter(
          f => f.geometry &&
          ["Polygon", "MultiPolygon"].includes(f.geometry.type)
        );

        if (features.length !== 1) {
          throw new Error(
            "Please upload a GeoJSON Feature or a FeatureCollection " +
            "containing exactly one polygon feature."
          );
        }
        geometry = features[0].geometry;
      } else {
        geometry = data;
      }
    }

    setImportedGeometry(geometry);

  } catch (err) {
    farmStatus(`Could not load boundary: ${err.message}`);
  }

  event.target.value = "";
}

async function searchFarmPlace(query) {
  const q = (query || "").trim();
  if (!q) { farmStatus("Enter a county, town or place name first."); return; }
  farmStatus(`Searching for ${q}…`);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ke&limit=1&q=${encodeURIComponent(q)}`;
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Search service returned ${response.status}`);
    const results = await response.json();
    if (!results.length) throw new Error("No matching place was found in Kenya.");
    const r = results[0];
    if (r.boundingbox) farmMap.fitBounds([[Number(r.boundingbox[0]), Number(r.boundingbox[2])], [Number(r.boundingbox[1]), Number(r.boundingbox[3])]], { maxZoom: 12 });
    else farmMap.setView([Number(r.lat), Number(r.lon)], 12);
    if (farmMarker) farmMap.removeLayer(farmMarker);
    farmMarker = L.marker([Number(r.lat), Number(r.lon)]).addTo(farmMap).bindPopup(r.display_name).openPopup();
    farmStatus(`Map moved to ${r.display_name}. Start drawing your farm boundary.`);
  } catch (err) { farmStatus(`Location search unavailable: ${err.message}. You can still zoom and pan the map manually.`); }
}

async function assessFarm() {
  let geometry = currentFarmGeometry();
  if (!geometry && farmPolygon) {
    const gj = farmPolygon.toGeoJSON();
    geometry = gj.geometry;
  }
  if (!geometry) return;
  const year = Number(farmEl("farm-year").value);
  const button = farmEl("farm-assess");
  button.disabled = true;
  farmEl("farm-results").textContent = "Analysing the drawn area against available research rasters…";
  try {
    const response = await fetch("/api/farm/assess", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ year, geometry, scenario: farmEl("farm-scen").value }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Assessment failed (${response.status}).`);
    renderFarmResults(data);
  } catch (err) {
    farmEl("farm-results").textContent = `Assessment could not be completed: ${err.message}`;
  } finally { button.disabled = false; }
}
function renderFarmResults(data) {
  const box = farmEl("farm-results");
  box.innerHTML = "";
  if (data.status === "unsupported_area" || data.status === "too_small_or_outside_grid") {
    box.append(Object.assign(document.createElement("p"), { className: "farm-result-status", textContent: "No supported risk result" }));
    box.append(Object.assign(document.createElement("p"), { className: "small", textContent: data.message }));
    return;
  }
  const heading = document.createElement("h3"); heading.textContent = data.status === "partial_coverage" ? "Partial research coverage" : "Assessment summary"; box.append(heading);
  const coverage = document.createElement("p"); coverage.className = "small"; coverage.textContent = `${data.coverage_pct}% of polygon grid cells are covered by the Kenya map (${data.valid_grid_cells} of ${data.polygon_grid_cells} cells).`; box.append(coverage);
  const score = document.createElement("p"); score.className = "farm-score"; score.textContent = data.mean_ensemble_score === null ? "–" : data.mean_ensemble_score.toFixed(4); box.append(score);
  const scoreLabel = document.createElement("p"); scoreLabel.className = "small"; scoreLabel.textContent = `Mean ensemble suitability score · ${data.year}`; box.append(scoreLabel);
  const table = document.createElement("table"); table.className = "farm-risk-table";
  data.risk_classes.forEach((c) => { const tr = document.createElement("tr"); const a = document.createElement("td"); a.innerHTML = `<span class="sw" style="background:${c.colour}"></span>`; const b = document.createElement("td"); b.textContent = c.name; const v = document.createElement("td"); v.textContent = `${c.percent_of_covered_cells}%`; tr.append(a,b,v); table.append(tr); });
  box.append(table);
  const canvas = document.createElement("canvas"); box.append(Object.assign(document.createElement("h3"), { textContent: "Climate outlook for this area, 2025–2040" }), canvas);
  new Chart(canvas, { type: "line", data: { labels: Array.from({ length: 16 }, (_, k) => 2025 + k), datasets: [
    { label: "SSP2-4.5", data: data.trend.ssp245, borderColor: "#d98c00" }, { label: "SSP5-8.5", data: data.trend.ssp585, borderColor: "#c0392b" }] },
    options: { scales: { y: { beginAtZero: true } } } });
  const note = document.createElement("p"); note.className = "small farm-disclaimer"; note.textContent = data.limitation; box.append(note);
}
