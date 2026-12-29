"""Compare the browser replay and Python integration using the same public cases.

Requires Python 3.9+ and Node 22.7+. No service, credentials or model required.
"""
import json
from pathlib import Path
import subprocess
import unittest

from examples.store import Item, reconcile

ROOT = Path(__file__).resolve().parents[1]
REPLAY = """
import {readFileSync} from 'node:fs';
import {replay} from './frontend/delivery.js';
const cases = JSON.parse(readFileSync('frontend/cases.json','utf8'));
const runs = [];
for (const first of [false, true]) {
    for (const second of [false, true]) {
        for (const fault of ['shuffled','duplicate','missing','mismatch','partial']) {
            runs.push(replay(cases, fault, [first,second]));
        }
    }
}
process.stdout.write(JSON.stringify(runs));
"""


class HandoffContract(unittest.TestCase):
    def test_replay_matches_python_queue(self):
        data = subprocess.check_output(
            ["node", "--input-type=module", "-e", REPLAY], cwd=ROOT, timeout=20
        )
        runs = json.loads(data)
        self.assertEqual(len(runs), 20)
        for run in runs:
            catalog = [Item(r["sku"], r["image_a"], r["image_b"], r["description"])
                       for r in run["catalog"]]
            args = (run["taskId"], catalog, run["task"])
            case = run["scenario"]
            with self.subTest(scenario=case, images=[r.image_a for r in catalog]):
                verdict = run["check"]
                if case in ("duplicate", "missing", "mismatch"):
                    self.assertEqual(verdict["state"], "blocked")
                    self.assertEqual(verdict["queue"], [])
                    with self.assertRaises(ValueError):
                        reconcile(*args)
                else:
                    self.assertEqual(verdict["state"], "partial" if case == "partial" else "matched")
                    self.assertEqual(reconcile(*args), verdict["queue"])


if __name__ == "__main__":
    unittest.main()
