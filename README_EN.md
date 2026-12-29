# <img src="frontend/logo.svg" width="32" alt=""> ColorSense AI

One product photo, two color grades. Pick a version before seeing the model’s preference, then check which file should go to the brand reviewer.

**[Open the viewer](https://rabbitshady.github.io/ColorSense-AI/)**　[Run a batch check](https://rabbitshady.github.io/ColorSense-AI/#delivery)　[12 sample pairs](https://rabbitshady.github.io/ColorSense-AI/#library)　[Retail field guide](docs/FIELD_GUIDE.md)　[API](docs/API.md)　[中文](README.md)

[![Drag the divider to compare two grades of the same photograph](assets/home1440.png)](https://rabbitshady.github.io/ColorSense-AI/)

## Try it in 30 seconds

1. Open the [coffee sample](https://rabbitshady.github.io/ColorSense-AI/#play/1). Compare the white cup and wooden table side by side, then drag the divider in the sliding view.
2. Pick A or B and reveal the model’s choice. Download the PDF and check the image order and recommendation against the screen.
3. Open the review queue (复核清单). Filter disagreements, approve a version or return the pair, and export CSV or JSON. Revealed records persist across pages and categories. Revisiting a pair and revealing a new choice replaces its record. Export before refreshing or starting a new round.

The public site uses precomputed model outputs. It accepts no uploads. Both input orders were evaluated independently, so swapping the images loads the matching prediction. The browser keeps your choices in memory and creates the report locally.

<details>
<summary>Result view and mobile preview</summary>

![Preference comparison and PDF download](assets/compare1440.png)

<img src="assets/home390.png" width="300" alt="Mobile viewer">

</details>

[Watch an earlier version of the interface (MP4)](frontend/demo.mp4)　[Photo credits and rights](docs/RIGHTS.md)

## Review and reconcile

![Illustrative review actions on the public samples](assets/review1440.png)

Reviewers can trace their initial pick, the model suggestion and the approved filename separately. Pending and returned pairs have no final file.

[![Simulated duplicate row and blocked handoff](assets/delivery.png)](https://rabbitshady.github.io/ColorSense-AI/#delivery)

Open the [batch exercise](https://rabbitshady.github.io/ColorSense-AI/#delivery). Start with out-of-order rows, then try a duplicate index, a missing row, a wrong task ID or a timeout. Retry just the failed item and export the record. Task IDs and transport faults are simulated locally. Image preferences come from the published examples.

## Which file goes into the catalog?

A reviewer picks B after the photographer swaps the two images. If the approval record contains only a letter, the team may publish the wrong file. This simulated retail pilot follows each decision back to a specific image version.

| Requirement | Integration | Acceptance check |
|---|---|---|
| Preserve file identity when images swap | Record both asset versions and their input order | Check the images, case ID and recommendation in the PDF against [both predictions](frontend/cases.json) |
| Match each result to its SKU | Keep the submission list by task ID and look up each one-based result index | Shuffle two returned rows and verify the [catalog example](examples/store.py) still resolves both SKUs |
| Handle partial batch failures | Retain error codes and separate failed pairs from successful comparisons and ties | Reconcile successes plus failures against the submitted count. Withhold recommendations for failed pairs and route ties to a reviewer |

The [retail field guide](docs/FIELD_GUIDE.md) includes a worked example, recovery checks and a review form. See [pilot designs for retail, post-production and camera QA](docs/USE_CASES.md). The viewer and field guides are in Chinese.

## Architecture and integration

![Separate paths for public examples and authorized inference](docs/system-en.svg)

**The public viewer** uses JavaScript, CSS and Canvas to read images and JSON from GitHub Pages. **The authorized workspace** uses Flask and Waitress to serve PyTorch inference on CPU. It accepts uploads and batches of one to three pairs, with CSV and Excel exports. Deployment designs cover Docker Compose and Nginx.

The example below requires an authorized service and the Python package `requests`. Run it from the repository root. Supply the trusted service URL and access code when prompted. GitHub Pages does not host the API.

```python
from getpass import getpass
from sdk.colorsense import Client

client = Client(input("Service origin: "), getpass("Invite: "))
if not client.ready():
    raise SystemExit("Service is not ready")

result = client.compare(
    "frontend/images/CS02a.jpg",
    "frontend/images/CS02b.jpg",
    "A white coffee cup on a wooden table.",
)
print(result["request_id"], result["winner"])
```

[API guide](docs/API.md)　[Python SDK](sdk/colorsense.py)　[Recorded response](frontend/example.json)　[Catalog integration](examples/store.py)

## Preview and publish

Run this command at the repository root, then open the local address printed in the terminal. The static viewer requires only Python 3 to serve the files.

```sh
python3 -m http.server 8000 --bind localhost --directory frontend
```

Run `python3 build.py` with no existing `dist/` directory. The build verifies the [frontend manifest](frontend.sha256) before creating the package. The [Pages workflow](.github/workflows/pages.yml) publishes only `dist/`.

## Measurements and limits

One local run used an Apple M6 with 32 GiB RAM and a single process sending sequential CS01 requests. The first HTTP request took 314.14 ms. All 12 subsequent requests succeeded, averaging 184.69 ms with a nearest-rank P95 of 201.42 ms. At this sample size P95 equals the maximum. This short test does not establish production availability or concurrent capacity.

The examples carry no human vote labels. Preference probabilities apply only to the current pair. They cannot predict a customer vote share, measure Kelvin or rank unrelated scenes. Check product color against the physical item and brand references before approval. This repository covers the frontend, precomputed examples, client code and pilot guides. Research code and model weights remain private.
