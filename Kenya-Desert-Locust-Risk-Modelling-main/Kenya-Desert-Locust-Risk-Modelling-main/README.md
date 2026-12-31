# Kenya Desert Locust Risk Modelling (2025–2040)

## Project overview

This project develops a Kenya-wide environmental risk modelling
workflow for the desert locust (*Schistocerca gregaria*).

It combines historical environmental predictors, spatial model
validation, Random Forest and XGBoost modelling, ensemble outputs,
historical risk mapping and future climate scenario projections.

The project covers:

- Historical mapping: 2018–2024.
- Future projections: 2025–2040.
- SSP2-4.5 (SSP245).
- SSP5-8.5 (SSP585).
- Random Forest, XGBoost and ensemble model outputs.
- Custom-area/farm assessment outputs, where available.

## Modelling approach

The workflow uses environmental predictors including rainfall,
temperature and wind speed.

Historical rainfall modelling uses CHIRPS. Historical temperature
and wind predictors use ERA5-Land. Future climate predictors use
NASA NEX-GDDP-CMIP6 multi-model projections.

The primary model is Random Forest. XGBoost and an arithmetic-mean
ensemble are retained for comparison.

## Important scientific limitations

1. Model scores represent relative environmental suitability/risk.
   They are not calibrated probabilities of locust outbreaks.
2. Background points are not confirmed absences.
3. The occurrence dataset has limited unique spatial climate-grid
   support; model evaluation should be interpreted cautiously.
4. Future climate projections are preliminary and precipitation
   has not been bias-adjusted.
5. Future vegetation predictors are not included in the future
   projection model.
6. The climate grid is approximately 0.25 degrees. Small farm
   assessments inherit this coarse spatial resolution.
7. Historical and future climate products originate from different
   datasets and should be interpreted with this distinction in mind.

## Quality assurance status

The existing Stage 16 quality assurance report identified two
failed checks and one warning.

These findings are retained transparently in the project reports.
The project should not be described as having passed every final
quality assurance check until those findings are reviewed.

## Repository contents

This repository contains available notebooks, scripts, documentation,
selected reports, model evaluation tables and project metadata.

Large raster collections, raw occurrence/background datasets,
trained binary model packages and temporary files are excluded.
They remain in the original Google Drive project.

## Reproducibility

The original project workspace is organised into numbered stages.
Where available, notebooks and scripts are included in this repository.

The repository is not a complete standalone reproduction package
unless the excluded source datasets and raster inputs are also made
available through an appropriate data repository.

## Data and software

Primary data sources include:

- CHIRPS precipitation.
- ERA5-Land climate data.
- NASA NEX-GDDP-CMIP6 climate projections.
- MODIS vegetation products.
- Kenya administrative boundary data.

Software and tools include Python, Google Colab, Google Earth Engine,
pandas, scikit-learn, XGBoost, rasterio and geospatial libraries.

## Author

Project author: [Hope Kabura]

## Disclaimer

This project is intended for research and decision-support purposes.
Its outputs should be interpreted alongside field observations,
official locust monitoring and expert assessment.
