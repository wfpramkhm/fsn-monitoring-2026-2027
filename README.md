# Cambodia Food Security Monitor

Interactive dashboard of the Joint FSN Risk Monitoring, Cambodia. Static site: no server, no build step, no external libraries.
Open `index.html` locally or publish with GitHub Pages.

https://wfpramkhm.github.io/fsn-monitoring-2026-2027/

## Pages
| Page | Content | Data |
|---|---|---|
| `index.html` Overview | Status of the five sections, sections over time, province hotspots (indicative), data completeness, key series | `data/monitor_data.js`, `data/fsn_data.js` |
| `section.html#s=1` to `#s=4` | Climate and water, Agriculture, Macro and prices, Food basket and markets: levels over time, analysts' decisions, indicator cards, detail with status bands, monthly history, province map, ranking and province levels over time | `data/monitor_data.js` (from the Indicators and Data Template: Data (long), Series, Upstream weekly) |
| `households.html` | Section 5, calculated directly from the household phone survey | `data/fsn_data.js` |

Levels: the analysts' level (Data (long) column T) where set, otherwise the suggested level (column S); the reason (column U) is shown with it.
Values: column H as text, column I for charts and maps. Rows marked simulated are labelled everywhere and can be hidden with "Show simulated placeholders".

## Files
| Path | What it is |
|---|---|
| `assets/` | Page code and style (`common.js` is shared) |
| `data/monitor_data.js` | Sections 1 to 4, rebuilt by `monitor.py` from the template |
| `data/fsn_data.js` | Section 5, rebuilt by `fsn_pipeline.py` from the survey |
| `data/boundaries.js` | Province boundaries (`--boundaries`); `null` = tile grid |
| `data/external_indicators.csv` | Household-page values from other sources (5.2a, official FIES) |

The data files hold aggregated indicators only. No household records.

## Publish on GitHub Pages (once)
1. Create a repository, for example `fsn-dashboard`, and upload this folder (or `git push`).
2. Settings > Pages > Deploy from a branch: `main`, folder `/ (root)`.
3. The site appears at `https://<account>.github.io/fsn-dashboard/`.

## Updating
- New template (monthly): drag it onto `update_dashboard.bat` (Mac: `./update_dashboard.sh TEMPLATE.xlsx`).
- New survey round: drag the dataset onto `publish_to_github.bat`.
Both push to the repository if it is cloned next to the pipeline folder as `fsn-dashboard`.
