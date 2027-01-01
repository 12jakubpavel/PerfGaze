# PerfGaze

PerfGaze turns k6 performance test results into an interactive, self-contained
HTML report. It runs locally, and the report opens in any browser without a server.

## How it works

1. `perfgaze run` starts k6 with JSON output, or reads an existing k6 JSON file (`--from-json`).
2. The file is read line by line and aggregated overall, per stage and per endpoint.
3. Each request is categorized as `pages`, `api`, `assets` or `other`: first by the `type` tag in
   your script, then by the URL patterns in `.perfgaze.yaml`, then by built-in heuristics.
4. The run is saved to `./perfgaze/outputs_N/` and rendered into `report.html`.

| Part | Contents |
|------|----------|
| `backend/` | Python package and the `perfgaze` CLI |
| `frontend/` | React app used as the report UI |
| `examples/` | Sample k6 scripts |

## Installation

### Requirements

- Python 3.10+
- Git
- k6
- Node.js 20+

### 1. Get the source

```bash
git clone <your-repository-url> PerfGaze
cd PerfGaze
```

### 2. Install the CLI

macOS / Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e backend
perfgaze --help
```

Windows (PowerShell):

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -e backend
perfgaze --help
```

### 3. Build the report UI

Without this step PerfGaze still works, but produces only a minimal fallback report.

```bash
cd frontend
npm install
npm run build
cd ..
```

Then copy the built file into the Python package:

```bash
# macOS / Linux
cp frontend/dist/index.html backend/perfgaze/_assets/report.html
```

```powershell
# Windows
copy frontend\dist\index.html backend\perfgaze\_assets\report.html
```

## Usage

Run these from the repository root with the virtual environment activated.

```bash
# run a k6 script
perfgaze run examples/basic-api.js --name "first run"

# build a report from an existing file (created by: k6 run --out json=output.json script.js)
perfgaze run --from-json output.json

# list saved runs and open one (use the run id or its prefix)
perfgaze history
perfgaze report <run-id> --open

# compare two runs
perfgaze compare <baseline-id> <current-id> --open
```

To start in your own project, run `perfgaze init` there. It creates `.perfgaze.yaml` and
`perf-tests/example.js`.

The `browser-test.js` example additionally needs a Chromium-based browser installed.

### Useful `run` options

| Option | Effect |
|--------|--------|
| `--name`, `-n` | Name of the run |
| `--output-html FILE` | Also write the HTML report to this file |
| `--output-md FILE` | Write a Markdown summary, e.g. for a pull request comment |
| `--baseline ID --fail-on regression` | Exit with code 1 on a regression or failed thresholds |
| `--quiet`, `-q` | CI mode with one line of JSON output |
| `--no-history` | Do not save the run |
| `--output-dir`, `-O` | Where to save runs (or set `PERFGAZE_HOME`) |
| `--k6-arg ARG` | Pass an argument to k6 (repeatable) |
| `--custom-metrics FILE` | Add your own metrics from a JSON file |

Custom metrics file (`stage` is optional and takes a stage name or index):

```json
{
  "version": 1,
  "metrics": [{ "name": "Checkout time", "value": 1230, "unit": "ms", "stage": 1 }]
}
```

Run `perfgaze <command> --help` for all options.

## Sensitive data

Reports and saved runs can contain tested URLs (including query parameters) and the source of your
k6 script. Do not hardcode passwords or tokens in scripts; read them from `__ENV` instead.

The `.gitignore` in this repository excludes the default run data and report files. If you choose
your own file names or output directory, keep them outside the repository or ignore them too.

## Development

```bash
# tests (k6 not needed)
pip install -e "backend[dev]"
pytest backend/tests

# report UI with demo data
cd frontend
npm run dev
```

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `perfgaze` is not recognized | Activate the virtual environment again |
| `k6 not found on PATH` | Install k6 and restart the terminal, or use `--from-json` |
| Report looks minimal | Build the report UI (installation step 3) |
