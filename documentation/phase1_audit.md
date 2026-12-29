# Phase 1 — Existing DSS audit and protection

## Inventory inspected
- Flask backend: `backend/app.py`
- Leaflet frontend: `frontend/index.html`, `frontend/js/app.js`, `frontend/css/style.css`
- Annual risk maps and raster arrays for 2018–2024
- Environmental PNG layers and compressed arrays
- Lower Tana boundary GeoJSON
- CMIP6 climate outlook and climate-informed projection metadata/maps
- Render deployment configuration and Python requirements

## Existing coverage
`data/meta.json` identifies the study area as Tana River County, Kenya. The raster grid is 519 columns × 757 rows, EPSG:4326 in the GeoTIFF downloads, with bounds approximately west 38.4211, east 40.7522, south -3.0729, north 0.3272. It is not a national Kenya grid.

Annual risk products are present for 2018–2024. The environment metadata lists rainfall, air temperature, humidity, PCI, soil moisture, soil type, elevation, slope, TWI, elevation variability, NDVI, EVI, SAVI, LST, TCI, VHI and LULC. The current model metadata identifies SAVI, Rainfall, PCI and SoilMoisture as the `S3_climate_vegetation` predictor set.

## Model and projection limitations identified
- No fitted RF/XGBoost model files are present in this repository ZIP; the app serves precomputed risk arrays and model metadata.
- `data/projections/projections.json` describes exploratory CMIP6-based climatic suitability products under SSP2-4.5 and SSP5-8.5 for 2025–2032, 2033–2040 and 2025–2040.
- Projection bounds match the Lower Tana raster extent, not Kenya. The products are period-based, not individual annual predictions.
- Therefore national and year-by-year 2025–2040 farm risk assessments require new national environmental data, documented annualisation/temporal handling, compatible model development and independent spatial validation.

## API inventory
Existing routes include `/api/health`, `/api/years`, `/api/meta`, `/api/boundary`, `/api/risk/...`, `/api/statistics`, `/api/download/...`, `/api/environment`, `/api/model`, `/api/importance`, `/api/climate`, `/api/projections`, and `/api/point`.

## Initial safe implementation
Added a separate Farm Assessment view and `/api/farm/assess` endpoint. It accepts a GeoJSON Polygon or MultiPolygon, samples cell centres from the existing Lower Tana arrays, and returns class proportions and environmental summaries only where the existing risk raster provides coverage. Unsupported areas receive an explicit no-coverage response. No existing research arrays, annual maps, thresholds or climate products were edited.

## Backup and deployment
The original uploaded ZIP remains unchanged. Changes are in a separate working copy and should be reviewed locally before being committed to a new Git branch. Do not replace the live Render deployment until local tests and a staging deployment pass.

## Next required work
1. Add an authoritative Kenya county boundary dataset with source, licence and date.
2. Build a national environmental-data pipeline with harmonised CRS, grid, resolution, units and temporal aggregation.
3. Decide how to represent CMIP6 annual values; do not treat period averages as annual observations.
4. Recover or rebuild model training artefacts and establish national spatial validation before issuing national risk classes.
5. Add farm-level uncertainty, extrapolation and missing-data reporting for national coverage.
