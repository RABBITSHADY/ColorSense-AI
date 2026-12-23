<img src="frontend/logo.svg" width="56" alt="ColorSense AI">

# ColorSense AI

Intelligent Image Color Temperature Assessment Platform

Compare two grades of the same scene, choose one before revealing the model's preference and download a review report.

[中文](README.md) · [Pages preview after publication](https://rabbitshady.github.io/ColorSense-AI/) · [Recorded walkthrough](frontend/demo.mp4) · [API](docs/API.md) · [Mobile preview](assets/home390.png)

![Product](assets/home1440.png)

## Try the static edition

Run `python3 -m http.server 8000 --bind localhost --directory frontend` at the repository root. Open the local URL shown by Python. No inference service is required. Use `python3 build.py` with a fresh dist directory to verify the manifest and package the Pages site.

Choose a scene, move the divider or swap the inputs, vote and reveal the stored prediction. Both orders were evaluated separately for all 12 pairs. The browser keeps choices in memory and generates a PDF locally. No human panel labels are supplied.

![Pair review](assets/compare1440.png)

## Integration and deployment

I built the interaction, inference adapter, reports, deployment tooling and regression checks. The browser uses JavaScript modules and Canvas. The private Flask and Waitress service runs PyTorch on CPU, with Docker Compose and Nginx deployment templates. An authorized session accepts uploads and small batches, with CSV and Excel export. See [simulated retail, photography and camera QA workflows](docs/USE_CASES.md).

![Architecture](docs/system-en.svg)

Install requests for the Python client. Run the [catalog example](examples/store.py) with `python3 -m examples.store` against an authorized service.

```python
from getpass import getpass
from sdk.colorsense import Client
api = Client(input("Service origin: "), getpass())
print(api.compare("A.jpg", "B.jpg", "A white cup on a table.")["winner"])
```

## Evidence and limitations

One local Apple M6 run with 32 GiB RAM took 314.14 ms for the first HTTP request. The next 12 sequential CS01 requests all succeeded, averaging 184.69 ms with a nearest-rank P95 of 201.42 ms. P95 equals the maximum at this sample size. These results cover one short local run.

Pair scores depend on inputs and order. Preferences are uncalibrated and cannot measure Kelvin, rank unrelated scenes or replace human approval. Future work includes cross-platform checks and structured human review.

The repository contains the product frontend, real precomputed examples, client code and solution notes. Unpublished research code and model weights remain private. Live inference is available through an authorized private service. See [asset credits and rights](docs/RIGHTS.md).
