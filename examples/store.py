"""Catalog integration example. Never publishes a decision or changes a catalog."""
from getpass import getpass
from typing import NamedTuple


class Item(NamedTuple):
    sku: str
    image_a: str
    image_b: str
    description: str


CATALOG = (
    Item("coffee-01", "frontend/images/CS02a.jpg", "frontend/images/CS02b.jpg",
         "A white coffee cup on a wooden table."),
    Item("garden-02", "frontend/images/CS05a.jpg", "frontend/images/CS05b.jpg",
         "A garden pavilion beside a pond and a stone lantern."),
)


def reconcile(task_id, catalog, task):
    """Return a review queue in submission order, or reject the entire batch."""
    size = len(catalog)
    if not 1 <= size <= 3 or not isinstance(task, dict):
        raise ValueError("Invalid batch")
    if not task_id or task.get("task_id") != task_id or task.get("status") != "done":
        raise ValueError("Task mismatch or unfinished task")
    counts = [task.get(k) for k in ("total", "success", "failed")]
    if any(type(n) is not int or n < 0 for n in counts):
        raise ValueError("Invalid counters")
    total, success, failed = counts
    rows = task.get("results")
    if total != size or success + failed != size or not isinstance(rows, list):
        raise ValueError("Batch totals disagree with submission")

    queue = [None] * size
    failures = 0
    for row in rows:
        index = row.get("index") if isinstance(row, dict) else None
        if type(index) is not int or not 1 <= index <= size:
            raise ValueError("Invalid result index")
        if queue[index - 1] is not None:
            raise ValueError("Duplicate result index")

        item = catalog[index - 1]
        record = {"sku": item.sku, "index": index, "task_id": task_id}
        if row.get("status") == "ok":
            winner = row.get("winner")
            if winner not in ("A", "B", "tie") or row.get("code"):
                raise ValueError("Invalid successful result")
            record["winner"] = winner
            if winner != "tie":
                record["suggested_file"] = item.image_a if winner == "A" else item.image_b
        elif row.get("status") == "failed":
            code = row.get("code")
            if not isinstance(code, str) or not code.strip():
                raise ValueError("Missing error code")
            record["code"] = code
            failures += 1
        else:
            raise ValueError("Unexpected row status")
        queue[index - 1] = record

    if None in queue or failures != failed:
        raise ValueError("Missing results or inconsistent failure count")
    return queue


def review(client):
    if not client.ready():
        raise RuntimeError("Service is not ready")
    pairs = [(item.image_a, item.image_b, item.description) for item in CATALOG]
    task_id = client.batch(pairs)
    print("Task", task_id)
    queue = reconcile(task_id, CATALOG, client.wait(task_id))
    for item in queue:
        print(item["sku"], item.get("winner", item.get("code")),
              item.get("suggested_file", "—"), "Manual review required")
    return queue


if __name__ == "__main__":
    from sdk.colorsense import Client

    review(Client(input("Service origin: "), getpass("Invite: ")))
