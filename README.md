# Cambodia Household Food Security Monitor

Interactive dashboard for Section 5 (household indicators) of the Joint FSN Risk Monitoring, Cambodia.
Static site: no server, no build step, no external libraries. Open `index.html` locally or publish with GitHub Pages.

## Files
| Path | What it is |
|---|---|
| `index.html` | The page |
| `assets/app.js`, `assets/style.css` | Dashboard code and style |
| `data/fsn_data.js` | All indicator values for all rounds. Rewritten by `fsn_pipeline.py` every round |
| `data/boundaries.js` | Optional province boundaries (`--boundaries` in the pipeline). `null` = tile grid |
| `data/external_indicators.csv` | Values not measured by the survey: 5.2a wage-to-food index, official FIES (Rasch) |

The data file holds aggregated indicators only (shares, confidence intervals, counts by group). No household records.

## Publish on GitHub Pages (once)
1. Create a repository on GitHub, for example `fsn-dashboard` (private if your data rules require, Pages on private repos needs a paid plan or an organisation).
2. Upload the contents of this folder (or `git push`).
3. Repository Settings > Pages > Source: "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
4. The site appears at `https://<your-account>.github.io/fsn-dashboard/` after about a minute.

## Every round
Run the pipeline with `--site` pointing to your local clone of the repository, then commit and push:
```
python fsn_pipeline.py DATA.xlsx --plan FSN-HH_Survey_Tabulation_Plan.xlsx --out output --site path/to/fsn-dashboard
cd path/to/fsn-dashboard
git add -A
git commit -m "Round R2"
git push
```
`publish_to_github.bat` in the pipeline folder does all of this in one double-click.

## Sharing a view
The address keeps the round, indicator and breakdown, for example `index.html#r=R1&i=5.9a&d=IDPoor`. Copy it from the address bar.
