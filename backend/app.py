"""
Tana River Desert Locust Risk Decision Support System - Flask backend.

Serves the website (frontend/) and a JSON API built from the files in data/ and
processed_data/statistics/ (made by the Step 4 build cell in Colab).
Risk classes are RELATIVE environmental suitability, not confirmed locust presence or a forecast.
"""
import json
import os
from pathlib import Path

import numpy as np
from flask import Flask, abort, jsonify, request, send_file, send_from_directory

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "data"
STATS = BASE / "processed_data" / "statistics"
FRONTEND = BASE / "frontend"

app = Flask(__name__, static_folder=None)
app.json.sort_keys = False      # keep the order written by the build (e.g. rainfall first)


def load_json(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


META = load_json(DATA / "meta.json", {})
YEARS = [int(y) for y in META.get("years", [])]
RISK_STATS = load_json(STATS / "risk_statistics.json", {"by_year": {}})
ENV = load_json(DATA / "environment.json", {"variables": []})
ENV_BY_KEY = {v["key"]: v for v in ENV["variables"]}
ENV_MEANS = load_json(STATS / "environment_means.json", {})
MODEL = load_json(DATA / "model.json", {})
IMPORTANCE = load_json(DATA / "importance.json", {})
CLIMATE = load_json(DATA / "climate" / "climate.json", None)
PROJECTIONS = load_json(DATA / "projections" / "projections.json", None)
GRID = META.get("grid", {})
CLASS_BY_CODE = {c["code"]: c for c in META.get("classes", [])}


def load_array(name):
    """Arrays are stored compressed (.npz) to keep the repository small; loaded once into memory."""
    p = DATA / "arrays" / name
    if not p.exists():
        return None
    with np.load(p) as z:
        return z["a"]


CLS = load_array("risk_classes.npz")
SCORE = load_array("ensemble_score.npz")
ENV_ARR = {k: load_array(f"env_{k}.npz") for k in ENV_BY_KEY}


def year_or_404(year):
    if year not in YEARS:
        return jsonify(error=f"No risk map for {year}.", available_years=YEARS), 404
    return None


# ------------------------------------------------------------------ website
@app.route("/")
def home():
    return send_from_directory(FRONTEND, "index.html")


@app.route("/css/<path:name>")
def css(name):
    return send_from_directory(FRONTEND / "css", name)


@app.route("/js/<path:name>")
def js(name):
    return send_from_directory(FRONTEND / "js", name)


@app.route("/assets/<path:name>")
def assets(name):
    return send_from_directory(FRONTEND / "assets", name)


@app.route("/vendor/<path:name>")
def vendor(name):
    return send_from_directory(FRONTEND / "vendor", name, max_age=604800)


# ------------------------------------------------------------------ information
@app.route("/api/health")
def health():
    return jsonify(status="ok" if YEARS else "no_data", years=YEARS, study_area=META.get("study_area"),
                   built=META.get("built"), environment_layers=len(ENV_BY_KEY), climate_outlook=CLIMATE is not None,
                   risk_projections=PROJECTIONS is not None)


@app.route("/api/years")
@app.route("/api/available_years")          # older name, kept so earlier code still works
def years():
    return jsonify(years=YEARS, latest=YEARS[-1] if YEARS else None)


@app.route("/api/meta")
def meta():
    return jsonify(META)



@app.route("/api/counties")
def kenya_counties():
    """Return Kenya's 47 ADM1 county polygons; geography only."""
    p = DATA / "boundaries" / "kenya_counties.geojson"
    if not p.exists():
        return jsonify(error="Kenya county boundary file missing."), 404
    return send_file(p, mimetype="application/geo+json", max_age=86400)


@app.route("/api/national")
def national_results():
    return send_file(DATA / "national.json", mimetype="application/json")


@app.route("/api/boundary")
def boundary():
    p = DATA / "boundaries" / "lower_tana_basin.geojson"
    if not p.exists():
        return jsonify(error="Boundary file missing."), 404
    return send_file(p, mimetype="application/geo+json")


# ------------------------------------------------------------------ risk maps and statistics
@app.route("/api/risk/<int:year>")
def risk_info(year):
    bad = year_or_404(year)
    if bad:
        return bad
    return jsonify(year=year, title=f"Relative desert locust risk, {year}", bounds=META["bounds"],
                   layers={"classes": f"/api/risk/{year}/classes.png",
                           "high_very_high": f"/api/risk/{year}/high_very_high.png",
                           "score": f"/api/risk/{year}/score.png"},
                   statistics=RISK_STATS["by_year"].get(str(year)))


@app.route("/api/risk/<int:year>/<layer>.png")
def risk_png(year, layer):
    if year not in YEARS or layer not in ("classes", "high_very_high", "score"):
        abort(404)
    p = DATA / "risk_maps" / str(year) / f"{layer}.png"
    if not p.exists():
        abort(404)
    return send_file(p, mimetype="image/png", max_age=86400)


@app.route("/api/statistics")
def statistics_all():
    return jsonify(years=YEARS, by_year=RISK_STATS["by_year"])


@app.route("/api/statistics/<int:year>")
def statistics_year(year):
    bad = year_or_404(year)
    if bad:
        return bad
    return jsonify(RISK_STATS["by_year"][str(year)])


@app.route("/api/download/<int:year>/<kind>")
def download(year, kind):
    names = {"classes": f"risk_classes_{year}.tif", "score": f"ensemble_score_{year}.tif"}
    if year not in YEARS or kind not in names or not (DATA / "downloads" / names[kind]).exists():
        abort(404)
    return send_file(DATA / "downloads" / names[kind], as_attachment=True, download_name=names[kind])


# ------------------------------------------------------------------ environmental layers
@app.route("/api/environment")
def environment():
    return jsonify(variables=ENV["variables"], means=ENV_MEANS)


@app.route("/api/environment/<key>/<int:year>.png")
def environment_png(key, year):
    v = ENV_BY_KEY.get(key)
    if v is None or year not in YEARS:
        abort(404)
    p = DATA / "environmental_layers" / key / ("static.png" if v["static"] else f"{year}.png")
    if not p.exists():
        abort(404)
    return send_file(p, mimetype="image/png", max_age=86400)


# ------------------------------------------------------------------ model
@app.route("/api/model")
def model():
    return jsonify(MODEL)


@app.route("/api/importance")
def importance():
    return jsonify(IMPORTANCE)


# ------------------------------------------------------------------ CMIP6 climate outlook
@app.route("/api/climate")
def climate():
    if CLIMATE is None:
        return jsonify(available=False, message="The CMIP6 climate outlook has not been added yet (Step 9)."), 404
    return jsonify(available=True, **CLIMATE)


# ------------------------------------------------------------------ climate-informed risk projections
@app.route("/api/projections")
def projections():
    if PROJECTIONS is None:
        return jsonify(available=False, message="Climate-informed risk projections have not been added yet (Steps 10-12)."), 404
    return jsonify(available=True, **PROJECTIONS)


@app.route("/api/projections/map/<name>")
def projection_map(name):
    if PROJECTIONS is None or not name.endswith(".png") or "/" in name or ".." in name:
        abort(404)
    p = DATA / "projections" / "maps" / name
    if not p.exists():
        abort(404)
    return send_file(p, mimetype="image/png", max_age=86400)


@app.route("/api/climate/map/<name>")
def climate_map(name):
    if CLIMATE is None or not name.endswith(".png") or "/" in name or ".." in name:
        abort(404)
    p = DATA / "climate" / "maps" / name
    if not p.exists():
        abort(404)
    return send_file(p, mimetype="image/png", max_age=86400)


# ------------------------------------------------------------------ point query
@app.route("/api/point")
def point():
    try:
        year = int(request.args["year"])
        lat, lng = float(request.args["lat"]), float(request.args["lng"])
    except (KeyError, ValueError):
        return jsonify(error="year, lat and lng must be numbers."), 400
    bad = year_or_404(year)
    if bad:
        return bad
    col = int(np.floor((lng - GRID["left"]) / GRID["res"]))
    row = int(np.floor((GRID["top"] - lat) / GRID["res"]))
    if not (0 <= row < GRID["height"] and 0 <= col < GRID["width"]) or CLS is None:
        return jsonify(inside=False, message="Outside the study area.")
    i = YEARS.index(year)
    code = int(CLS[i, row, col])
    if code == 0:
        return jsonify(inside=False, message="Outside the basin boundary or no prediction here.")
    env = {}
    for k, arr in ENV_ARR.items():
        if arr is None:
            continue
        v = float(arr[0 if ENV_BY_KEY[k]["static"] else min(i, arr.shape[0] - 1), row, col])
        if np.isfinite(v):
            cats = {c["code"]: c["name"] for c in ENV_BY_KEY[k].get("categories", [])}
            env[k] = cats.get(int(v), round(v, 3)) if cats else round(v, 3)
    score = float(SCORE[i, row, col]) if SCORE is not None else float("nan")
    c = CLASS_BY_CODE[code]
    return jsonify(inside=True, year=year, lat=lat, lng=lng, class_code=code, class_name=c["name"],
                   colour=c["colour"], guidance=c["guidance"],
                   score=round(score, 4) if np.isfinite(score) else None, environment=env)


# ------------------------------------------------------------------ farm polygon assessment
def _ring_mask(ring, xx, yy):
    """Return raster-cell centres inside a GeoJSON linear ring (vectorised ray casting)."""
    coords = np.asarray(ring, dtype=float)
    if coords.ndim != 2 or coords.shape[0] < 4 or coords.shape[1] < 2:
        raise ValueError("Each polygon ring must contain at least four [longitude, latitude] positions.")
    coords = coords[:, :2]
    if not np.isfinite(coords).all():
        raise ValueError("Polygon coordinates must be finite numbers.")
    if np.any(np.abs(coords[:, 0]) > 180) or np.any(np.abs(coords[:, 1]) > 90):
        raise ValueError("Polygon coordinates must be longitude/latitude values (EPSG:4326).")
    if not np.allclose(coords[0], coords[-1]):
        coords = np.vstack([coords, coords[0]])
    inside = np.zeros(xx.shape, dtype=bool)
    x1, y1 = coords[:-1, 0], coords[:-1, 1]
    x2, y2 = coords[1:, 0], coords[1:, 1]
    for ax, ay, bx, by in zip(x1, y1, x2, y2):
        crosses = (ay > yy) != (by > yy)
        x_cross = (bx - ax) * (yy - ay) / ((by - ay) if by != ay else 1e-30) + ax
        inside ^= crosses & (xx < x_cross)
    return inside

def _geometry_mask(geometry):
    """Rasterise GeoJSON Polygon/MultiPolygon to the current ~500 m grid centres."""
    if not isinstance(geometry, dict):
        raise ValueError("A GeoJSON Polygon or MultiPolygon geometry is required.")
    kind = geometry.get("type")
    coords = geometry.get("coordinates")
    if kind not in ("Polygon", "MultiPolygon") or not isinstance(coords, list):
        raise ValueError("Only GeoJSON Polygon and MultiPolygon geometries are supported.")
    if GRID.get("width") is None or GRID.get("height") is None or GRID.get("res") is None:
        raise ValueError("The study-area raster grid metadata is incomplete.")
    rows, cols = np.indices((int(GRID["height"]), int(GRID["width"])))
    xx = GRID["left"] + (cols + 0.5) * GRID["res"]
    yy = GRID["top"] - (rows + 0.5) * GRID["res"]
    polygons = [coords] if kind == "Polygon" else coords
    if not polygons:
        raise ValueError("The polygon geometry is empty.")
    mask = np.zeros(xx.shape, dtype=bool)
    total_vertices = 0
    for polygon in polygons:
        if not polygon or not isinstance(polygon, list):
            raise ValueError("Each polygon must contain an exterior ring.")
        total_vertices += sum(len(ring) for ring in polygon if isinstance(ring, list))
        if total_vertices > 5000:
            raise ValueError("The boundary has too many vertices (maximum 5,000). Simplify it and try again.")
        part = _ring_mask(polygon[0], xx, yy)
        for hole in polygon[1:]:
            part &= ~_ring_mask(hole, xx, yy)
        mask |= part
    return mask

@app.route("/api/farm/assess", methods=["POST"])
def farm_assess():
    """Summarise existing Lower Tana raster outputs inside a user-drawn farm polygon.

    This endpoint deliberately does not extrapolate the Lower Tana model to the rest
    of Kenya. It reports unsupported/partial coverage instead of inventing predictions.
    """
    payload = request.get_json(silent=True) or {}
    try:
        year = int(payload.get("year"))
    except (TypeError, ValueError):
        return jsonify(error="Choose a valid assessment year."), 400
    bad = year_or_404(year)
    if bad:
        return bad
    geometry = payload.get("geometry")
    try:
        polygon_mask = _geometry_mask(geometry)
    except (ValueError, TypeError, KeyError) as exc:
        return jsonify(error=str(exc)), 400
    total_cells = int(polygon_mask.sum())
    if total_cells == 0:
        return jsonify(status="too_small_or_outside_grid",
                       message="The drawn area contains no cell centres on the current ~500 m Lower Tana grid. It may be outside the study area or smaller than the raster resolution.",
                       grid_resolution_degrees=GRID.get("res")), 200
    i = YEARS.index(year)
    if CLS is None:
        return jsonify(status="unavailable", message="Risk arrays are not available."), 503
    valid = polygon_mask & (CLS[i] > 0)
    valid_cells = int(valid.sum())
    coverage = 100.0 * valid_cells / total_cells if total_cells else 0.0
    if valid_cells == 0:
        return jsonify(status="unsupported_area", coverage_pct=0.0, polygon_grid_cells=total_cells,
                       valid_grid_cells=0, message="This farm is outside the current Lower Tana research coverage. A Kenya-wide validated risk surface has not yet been added; no risk class has been estimated."), 200
    class_rows = []
    for code, meta in sorted(CLASS_BY_CODE.items()):
        n = int(np.count_nonzero(valid & (CLS[i] == int(code))))
        class_rows.append({"code": int(code), "name": meta["name"], "colour": meta["colour"],
                           "cells": n, "percent_of_covered_cells": round(100.0 * n / valid_cells, 2),
                           "guidance": meta.get("guidance", "")})
    score_mean = None
    if SCORE is not None:
        vals = SCORE[i][valid]
        vals = vals[np.isfinite(vals)]
        if vals.size:
            score_mean = round(float(np.mean(vals)), 5)
    env = []
    for key, arr in ENV_ARR.items():
        if arr is None:
            continue
        layer = arr[0 if ENV_BY_KEY[key].get("static") else min(i, arr.shape[0] - 1)]
        vals = layer[valid]
        vals = vals[np.isfinite(vals)]
        if not vals.size:
            continue
        meta = ENV_BY_KEY[key]
        categories = meta.get("categories", [])
        if categories:
            values, counts = np.unique(vals.astype(int), return_counts=True)
            mode_code = int(values[int(np.argmax(counts))])
            label = next((c.get("label", c.get("name")) for c in categories if int(c.get("code", -999)) == mode_code), str(mode_code))
            value = {"type": "modal_class", "code": mode_code, "label": label}
        else:
            value = {"type": "mean", "value": round(float(np.mean(vals)), 4)}
        env.append({"key": key, "label": meta.get("label", key), "unit": meta.get("unit", ""),
                    "source": meta.get("source", "Not documented"), "value": value})
    return jsonify(status="assessed" if coverage >= 99.9 else "partial_coverage", year=year,
                   study_area=META.get("study_area"), coverage_pct=round(coverage, 2),
                   polygon_grid_cells=total_cells, valid_grid_cells=valid_cells,
                   approximate_grid_resolution="~500 m", mean_ensemble_score=score_mean,
                   risk_classes=class_rows, environmental_summary=env,
                   limitation="Assessment uses existing precomputed Lower Tana research rasters only. It is not a Kenya-wide prediction, a confirmed infestation, or a calibrated probability of occurrence.")


@app.errorhandler(404)
def not_found(e):
    if request.path.startswith("/api/"):
        return jsonify(error="Not found.", path=request.path), 404
    return e




@app.route("/api/model-details")
def model_details():
    from pathlib import Path
    p = Path(__file__).resolve().parents[1] / "data" / "model.json"
    return send_file(p, mimetype="application/json", max_age=3600)


@app.route("/api/model-importance")
def model_importance():
    from pathlib import Path
    p = Path(__file__).resolve().parents[1] / "data" / "importance.json"
    return send_file(p, mimetype="application/json", max_age=3600)


@app.route("/api/climate-metadata")
def climate_metadata():
    from pathlib import Path
    p = Path(__file__).resolve().parents[1] / "data" / "climate" / "climate.json"
    return send_file(p, mimetype="application/json", max_age=3600)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False)
