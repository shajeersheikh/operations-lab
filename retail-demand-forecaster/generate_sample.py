"""Generate deterministic, synthetic sales and inventory CSV files for the demo."""
import csv
import random
from datetime import date, timedelta
from pathlib import Path

DAYS = 120
START = date(2026, 6, 1)
# sku: (base daily demand, weekend uplift, trend per day, noise)
SKUS = {
    "RICE-5KG": (14, 1.35, 0.03, 2.0),
    "OIL-1L": (22, 1.10, 0.00, 3.0),
    "TEA-950G": (9, 1.60, 0.02, 1.5),
    "SOAP-3PK": (6, 1.00, -0.01, 1.2),
}
INVENTORY = [
    ("RICE-5KG", 90, 0, 5, 1400, 0.95),
    ("OIL-1L", 210, 100, 4, 490, 0.95),
    ("TEA-950G", 25, 0, 7, 980, 0.97),
    ("SOAP-3PK", 400, 0, 3, 310, 0.90),
]


def generate(folder):
    rng = random.Random(42)
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "sales.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(("date", "sku", "units_sold"))
        for sku, (base, weekend, trend, noise) in SKUS.items():
            for i in range(DAYS):
                day = START + timedelta(days=i)
                factor = weekend if day.weekday() >= 4 else 1.0  # Fri-Sun
                units = max(0, round((base + trend * i) * factor + rng.gauss(0, noise)))
                writer.writerow((day.isoformat(), sku, units))
    with (folder / "inventory.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(("sku", "on_hand", "on_order", "lead_time_days", "unit_cost_pkr", "service_level"))
        writer.writerows(INVENTORY)


if __name__ == "__main__":
    generate(Path(__file__).parent / "data")
    print("Wrote data/sales.csv and data/inventory.csv (synthetic)")
