import csv
import random
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import demand_forecaster as df  # noqa: E402
import generate_sample  # noqa: E402

WEEKLY = [5, 5, 5, 5, 20, 20, 20] * 8  # 56 days, strong weekday pattern


def write_csv(folder, name, header, rows):
    path = Path(folder) / name
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(header)
        writer.writerows(rows)
    return path


class ModelTests(unittest.TestCase):
    def test_moving_average_uses_last_window(self):
        self.assertEqual(df.moving_average([1] * 10 + [7] * 7, 3), [7, 7, 7])

    def test_seasonal_average_repeats_weekly_pattern_beyond_one_week(self):
        forecast = df.seasonal_average(WEEKLY, 14)
        self.assertEqual(forecast, [5, 5, 5, 5, 20, 20, 20] * 2)

    def test_ses_weekday_handles_all_zero_history(self):
        self.assertEqual(df.ses_weekday([0] * 40, 5), [0.0] * 5)

    def test_backtest_prefers_seasonal_model_for_weekly_demand(self):
        results = df.backtest(WEEKLY)
        self.assertNotEqual(df.best_model(results), "moving_average")
        self.assertLess(results[df.best_model(results)][0], 0.01)
        self.assertGreater(results["moving_average"][0], 0.3)

    def test_backtest_requires_enough_history(self):
        with self.assertRaises(df.DataError):
            df.backtest([5] * 20)


class PlanningTests(unittest.TestCase):
    stock = {"on_hand": 30, "on_order": 10, "lead_time_days": 5, "unit_cost_pkr": 100, "service_level": 0.95}

    def test_constant_demand_reorder_math(self):
        row = df.plan_sku("X", [10] * 56, self.stock, review_days=7)
        self.assertEqual(row["forecast_lead_time_units"], "50.0")
        self.assertEqual(row["safety_stock"], "0.0")  # zero forecast error -> no buffer
        self.assertEqual(row["reorder_point"], "50.0")
        self.assertEqual(row["inventory_position"], "40")
        self.assertEqual(row["recommended_order_qty"], "80")  # 10 * (5 + 7) - 40
        self.assertEqual(row["order_cost_pkr"], "8000.00")
        self.assertEqual(row["status"], "REORDER NOW")

    def test_well_stocked_sku_needs_no_order(self):
        stock = dict(self.stock, on_hand=500)
        row = df.plan_sku("X", [10] * 56, stock)
        self.assertEqual(row["recommended_order_qty"], "0")
        self.assertEqual(row["status"], "OK")

    def test_higher_service_level_increases_safety_stock(self):
        rng = random.Random(7)
        noisy = [max(0, round(rng.gauss(12, 4))) for _ in range(56)]
        low = df.plan_sku("X", noisy, dict(self.stock, service_level=0.80))
        high = df.plan_sku("X", noisy, dict(self.stock, service_level=0.99))
        self.assertGreater(float(high["safety_stock"]), float(low["safety_stock"]))


class LoadingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def sales(self, rows):
        return write_csv(self.tmp.name, "sales.csv", df.SALES_COLUMNS, rows)

    def test_gaps_are_filled_with_zero(self):
        path = self.sales([("2026-01-01", "a", 5), ("2026-01-04", "a", 7)])
        series, last = df.load_sales(path)
        self.assertEqual(series["A"], [5, 0, 0, 7])
        self.assertEqual(str(last["A"]), "2026-01-04")

    def test_rejects_bad_rows(self):
        bad = [
            [("2026-01-01", "a", 5), ("2026-01-01", "a", 6)],  # duplicate
            [("2026-13-01", "a", 5)],  # bad date
            [("2026-01-01", "a", -1)],  # negative
            [("2026-01-01", "a", "x")],  # not a number
            [("2026-01-01", "", 5)],  # no sku
        ]
        for rows in bad:
            with self.subTest(rows=rows), self.assertRaises(df.DataError):
                df.load_sales(self.sales(rows))

    def test_rejects_wrong_headers(self):
        path = write_csv(self.tmp.name, "w.csv", ("day", "sku", "units"), [("2026-01-01", "a", 1)])
        with self.assertRaises(df.DataError):
            df.load_sales(path)

    def test_inventory_validation(self):
        header = df.INVENTORY_COLUMNS
        for row in (("a", 1, 0, 0, 10, 0.95), ("a", 1, 0, 3, 10, 1.0), ("a", -1, 0, 3, 10, 0.95)):
            with self.subTest(row=row), self.assertRaises(df.DataError):
                df.load_inventory(write_csv(self.tmp.name, "i.csv", header, [row]))

    def test_missing_sales_history_is_reported(self):
        sales = self.sales([("2026-01-01", "a", 5)])
        inventory = write_csv(self.tmp.name, "i.csv", df.INVENTORY_COLUMNS, [("b", 1, 0, 3, 10, 0.95)])
        with self.assertRaisesRegex(df.DataError, "B"):
            df.build_plan(sales, inventory)


class EndToEndTests(unittest.TestCase):
    def test_sample_data_produces_a_plan_and_csv(self):
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder) / "data"
            generate_sample.generate(data)
            rows = df.build_plan(data / "sales.csv", data / "inventory.csv")
            self.assertEqual([r["sku"] for r in rows], ["OIL-1L", "RICE-5KG", "SOAP-3PK", "TEA-950G"])
            self.assertTrue(all(r["status"] in {"OK", "REORDER NOW", "ORDER AT NEXT REVIEW"} for r in rows))
            out = Path(folder) / "plan.csv"
            self.assertEqual(df.main([str(data / "sales.csv"), str(data / "inventory.csv"), "--output", str(out)]), 0)
            with out.open(newline="") as stream:
                self.assertEqual(len(list(csv.DictReader(stream))), 4)

    def test_sample_generation_is_deterministic(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            generate_sample.generate(Path(a))
            generate_sample.generate(Path(b))
            self.assertEqual((Path(a) / "sales.csv").read_bytes(), (Path(b) / "sales.csv").read_bytes())

    def test_cli_reports_bad_input_without_traceback(self):
        with tempfile.TemporaryDirectory() as folder:
            bad = write_csv(folder, "s.csv", ("a", "b", "c"), [(1, 2, 3)])
            self.assertEqual(df.main([str(bad), str(bad)]), 1)
            self.assertEqual(df.main([str(Path(folder) / "missing.csv"), str(bad)]), 1)

    def test_spreadsheet_formula_prefixes_are_neutralised(self):
        self.assertEqual(df._safe_cell("=SUM(A1)"), "'=SUM(A1)")
        self.assertEqual(df._safe_cell("-5"), "-5")
        self.assertEqual(df._safe_cell("RICE"), "RICE")


if __name__ == "__main__":
    unittest.main()
