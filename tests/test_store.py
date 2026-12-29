"""Synthetic API fixtures for catalog routing only. No model, service or images."""
import io
import unittest
from contextlib import redirect_stdout
from unittest.mock import Mock

from examples.store import Item, reconcile, review

ITEMS = (
    Item("sample-1", "1a.jpg", "1b.jpg", "First sample"),
    Item("sample-2", "2a.jpg", "2b.jpg", "Second sample"),
)
TASK = "synthetic-task"


def fixture():
    return dict(task_id=TASK, status="done", total=2, success=2, failed=0,
                results=[dict(index=2, status="ok", winner="A"),
                         dict(index=1, status="ok", winner="B")])


class CatalogTests(unittest.TestCase):
    def test_shuffled_results_follow_submission_order(self):
        records = reconcile(TASK, ITEMS, fixture())
        self.assertEqual([(r["sku"], r["suggested_file"]) for r in records],
                         [("sample-1", "1b.jpg"), ("sample-2", "2a.jpg")])

    def test_swapping_inputs_changes_the_file_bound_to_a(self):
        swapped = ITEMS[1]._replace(image_a="2b.jpg", image_b="2a.jpg")
        records = reconcile(TASK, (ITEMS[0], swapped), fixture())
        self.assertEqual(records[1]["suggested_file"], "2b.jpg")

    def test_failure_and_tie_never_suggest_a_file(self):
        task = fixture()
        task.update(success=1, failed=1)
        task["results"][0].update(status="failed", code="TEST_ONLY")
        task["results"][1]["winner"] = "tie"
        a, b = reconcile(TASK, ITEMS, task)
        self.assertEqual(a["winner"], "tie")
        self.assertEqual(b["code"], "TEST_ONLY")
        self.assertNotIn("winner", b)
        for row in (a, b):
            self.assertNotIn("suggested_file", row)

    def test_missing_duplicate_out_of_range_and_malformed_indices(self):
        for index in (None, 2, 0, -1, 3, True, 1.0, "1"):
            with self.subTest(index=index):
                task = fixture()
                task["results"][1]["index"] = index
                with self.assertRaises(ValueError):
                    reconcile(TASK, ITEMS, task)
        task = fixture()
        task["results"].pop()
        with self.assertRaises(ValueError):
            reconcile(TASK, ITEMS, task)

    def test_mismatched_task_state_and_counts(self):
        for change in [dict(task_id="other"), dict(status="running"), dict(total=3),
                       dict(success=0), dict(success=1, failed=1), dict(total=True)]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                reconcile(TASK, ITEMS, dict(fixture(), **change))

    def test_unknown_status_cannot_be_counted_as_a_failure(self):
        task = fixture()
        task.update(success=1, failed=1)
        task["results"][1].update(status="pending", code="TEST_ONLY")
        with self.assertRaises(ValueError):
            reconcile(TASK, ITEMS, task)

    def test_no_partial_recommendations_on_invalid_final_row(self):
        client = Mock()
        client.ready.return_value = True
        client.batch.return_value = TASK
        task = fixture()
        task["results"][1]["winner"] = "invalid"
        client.wait.return_value = task
        output = io.StringIO()
        with redirect_stdout(output), self.assertRaises(ValueError):
            review(client)
        self.assertEqual(output.getvalue().strip(), "Task " + TASK)

    def test_offline_service_skips_submission(self):
        client = Mock()
        client.ready.return_value = False
        with self.assertRaises(RuntimeError):
            review(client)
        client.batch.assert_not_called()


if __name__ == "__main__":
    unittest.main()
