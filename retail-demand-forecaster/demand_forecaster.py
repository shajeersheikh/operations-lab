"""Retail demand forecasting and auto-reorder planning (standard library only).

Reads daily sales history and current inventory, back-tests three simple
forecasting models per SKU, picks the one with the lowest hold-out error and
turns its forecast into a reorder recommendation.
"""
import argparse
import csv
import math
import statistics
import sys
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

SALES_COLUMNS = ("date", "sku", "units_sold")
INVENTORY_COLUMNS = ("sku", "on_hand", "on_order", "lead_time_days", "unit_cost_pkr", "service_level")
PLAN_COLUMNS = (
    "sku", "best_model", "wape_pct", "forecast_lead_time_units", "safety_stock",
    "reorder_point", "inventory_position", "recommended_order_qty",
    "order_cost_pkr", "status",
)
MIN_HISTORY_DAYS = 28
PERIOD = 7


class DataError(ValueError):
    """Raised when an input file is malformed."""


# ---------------------------------------------------------------- loading
def _read_rows(path, columns):
    with Path(path).open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        if tuple(reader.fieldnames or ()) != columns:
            raise DataError("Expected CSV columns: " + ",".join(columns))
        for row in reader:
            if None in row or None in row.values():
                raise DataError(f"Line {reader.line_num}: expected {len(columns)} fields")
            yield reader.line_num, {key: value.strip() for key, value in row.items()}


def _number(text, line, name, minimum=0.0, integer=False):
    try:
        value = int(text) if integer else float(text)
    except ValueError:
        raise DataError(f"Line {line}: {name} must be a number") from None
    if not math.isfinite(value) or value < minimum:
        raise DataError(f"Line {line}: {name} must be at least {minimum:g}")
    return value


def load_sales(path):
    """Return {sku: [units per day, ...]} plus {sku: last_date}, gaps filled with 0."""
    seen = set()
    by_sku = defaultdict(dict)
    for line, row in _read_rows(path, SALES_COLUMNS):
        try:
            day = date.fromisoformat(row["date"])
        except ValueError:
            raise DataError(f"Line {line}: date must be YYYY-MM-DD") from None
        sku = row["sku"].upper()
        if not sku:
            raise DataError(f"Line {line}: sku is required")
        if (sku, day) in seen:
            raise DataError(f"Line {line}: duplicate row for {sku} on {day}")
        seen.add((sku, day))
        by_sku[sku][day] = _number(row["units_sold"], line, "units_sold", integer=True)
    if not by_sku:
        raise DataError("The sales file has no data rows")
    series, last_day = {}, {}
    for sku, days in by_sku.items():
        first, last = min(days), max(days)
        span = (last - first).days + 1
        series[sku] = [days.get(first + timedelta(days=i), 0) for i in range(span)]
        last_day[sku] = last
    return series, last_day


def load_inventory(path):
    inventory = {}
    for line, row in _read_rows(path, INVENTORY_COLUMNS):
        sku = row["sku"].upper()
        if not sku or sku in inventory:
            raise DataError(f"Line {line}: sku is missing or duplicated")
        level = _number(row["service_level"], line, "service_level")
        if not 0.5 <= level < 1:
            raise DataError(f"Line {line}: service_level must be from 0.5 up to (not including) 1")
        inventory[sku] = {
            "on_hand": _number(row["on_hand"], line, "on_hand"),
            "on_order": _number(row["on_order"], line, "on_order"),
            "lead_time_days": _number(row["lead_time_days"], line, "lead_time_days", 1, integer=True),
            "unit_cost_pkr": _number(row["unit_cost_pkr"], line, "unit_cost_pkr"),
            "service_level": level,
        }
    if not inventory:
        raise DataError("The inventory file has no data rows")
    return inventory


# ----------------------------------------------------------------- models
def moving_average(history, horizon, window=PERIOD):
    """Flat forecast equal to the mean of the last `window` days."""
    recent = history[-window:]
    return [sum(recent) / len(recent)] * horizon


def seasonal_average(history, horizon, weeks=4):
    """Average of the same weekday over the last `weeks` weeks (weekly pattern)."""
    forecast = []
    n = len(history)
    for step in range(horizon):
        # Most recent observed day with the same weekday as the forecast day.
        latest = n + step - PERIOD * (step // PERIOD + 1)
        same_day = [history[latest - PERIOD * k] for k in range(weeks) if latest - PERIOD * k >= 0]
        forecast.append(sum(same_day) / len(same_day) if same_day else history[-1])
    return forecast


def ses_weekday(history, horizon, alpha=0.3):
    """Simple exponential smoothing on de-seasonalised demand x weekday index."""
    n = len(history)
    overall = sum(history) / n
    if overall == 0:
        return [0.0] * horizon
    slots = [[] for _ in range(PERIOD)]
    for i, value in enumerate(history):
        slots[i % PERIOD].append(value)
    index = [(sum(s) / len(s)) / overall if s else 1.0 for s in slots]
    level = history[0] / (index[0] or 1.0)
    for i, value in enumerate(history):
        seasonal = index[i % PERIOD] or 1.0
        level = alpha * (value / seasonal) + (1 - alpha) * level
    return [level * index[(n + step) % PERIOD] for step in range(horizon)]


MODELS = {
    "moving_average": moving_average,
    "seasonal_average": seasonal_average,
    "ses_weekday": ses_weekday,
}


# --------------------------------------------------------------- back-test
def backtest(history, holdout=14):
    """Return {model: (wape, residual_std)} using the last `holdout` days as unseen data."""
    if len(history) < MIN_HISTORY_DAYS:
        raise DataError(f"Need at least {MIN_HISTORY_DAYS} days of history per SKU")
    train, actual = history[:-holdout], history[-holdout:]
    results = {}
    for name, model in MODELS.items():
        predicted = model(train, holdout)
        errors = [a - p for a, p in zip(actual, predicted)]
        total = sum(actual)
        wape = sum(abs(e) for e in errors) / total if total else float("inf")
        spread = statistics.pstdev(errors) if len(errors) > 1 else 0.0
        results[name] = (wape, spread)
    return results


def best_model(results):
    return min(results, key=lambda name: (results[name][0], name))


# ---------------------------------------------------------------- planning
def plan_sku(sku, history, stock, review_days=7):
    """Build one reorder recommendation row for a SKU."""
    results = backtest(history)
    name = best_model(results)
    wape, daily_sigma = results[name]
    lead = stock["lead_time_days"]
    horizon = lead + review_days
    forecast = MODELS[name](history, horizon)
    lead_demand = sum(forecast[:lead])
    z = statistics.NormalDist().inv_cdf(stock["service_level"])
    safety = z * daily_sigma * math.sqrt(lead)
    reorder_point = lead_demand + safety
    position = stock["on_hand"] + stock["on_order"]
    target = sum(forecast) + safety
    quantity = max(0, math.ceil(target - position))
    if position <= reorder_point:
        status = "REORDER NOW"
    elif quantity > 0:
        status = "ORDER AT NEXT REVIEW"
    else:
        status = "OK"
    return {
        "sku": sku,
        "best_model": name,
        "wape_pct": "n/a" if math.isinf(wape) else f"{wape * 100:.1f}",
        "forecast_lead_time_units": f"{lead_demand:.1f}",
        "safety_stock": f"{safety:.1f}",
        "reorder_point": f"{reorder_point:.1f}",
        "inventory_position": f"{position:g}",
        "recommended_order_qty": str(quantity),
        "order_cost_pkr": f"{quantity * stock['unit_cost_pkr']:.2f}",
        "status": status,
    }


def build_plan(sales_path, inventory_path, review_days=7):
    series, _ = load_sales(sales_path)
    inventory = load_inventory(inventory_path)
    missing = sorted(set(inventory) - set(series))
    if missing:
        raise DataError("No sales history for: " + ", ".join(missing))
    return [plan_sku(sku, series[sku], stock, review_days) for sku, stock in sorted(inventory.items())]


# --------------------------------------------------------------------- CLI
def _safe_cell(value):
    """Neutralise spreadsheet formula prefixes in exported text."""
    return "'" + value if value[:1] in ("=", "+", "-", "@") and not _is_number(value) else value


def _is_number(text):
    try:
        float(text)
        return True
    except ValueError:
        return False


def write_csv(rows, destination):
    with destination.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=PLAN_COLUMNS)
        writer.writeheader()
        writer.writerows({k: _safe_cell(v) for k, v in row.items()} for row in rows)


def print_table(rows):
    widths = {c: max(len(c), *(len(r[c]) for r in rows)) for c in PLAN_COLUMNS}
    print("  ".join(c.ljust(widths[c]) for c in PLAN_COLUMNS))
    for row in rows:
        print("  ".join(row[c].ljust(widths[c]) for c in PLAN_COLUMNS))


def main(argv=None):
    parser = argparse.ArgumentParser(description="Forecast demand and recommend reorder quantities.")
    parser.add_argument("sales", type=Path, help="CSV: date,sku,units_sold")
    parser.add_argument("inventory", type=Path, help="CSV: sku,on_hand,on_order,lead_time_days,unit_cost_pkr,service_level")
    parser.add_argument("--review-days", type=int, default=7, help="days between order reviews (default 7)")
    parser.add_argument("--output", type=Path, help="write the plan to this CSV file")
    args = parser.parse_args(argv)
    if args.review_days < 0:
        parser.error("--review-days must not be negative")
    try:
        rows = build_plan(args.sales, args.inventory, args.review_days)
    except (DataError, OSError) as issue:
        print(f"error: {issue}", file=sys.stderr)
        return 1
    print_table(rows)
    if args.output:
        write_csv(rows, args.output)
        print(f"\nPlan written to {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
