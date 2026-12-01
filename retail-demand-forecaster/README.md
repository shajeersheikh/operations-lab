# Retail Demand Forecaster

**Forecast daily demand per SKU, back-test the models, and get an automatic reorder recommendation.**

![License](https://img.shields.io/badge/License-Apache--2.0-34d399?style=for-the-badge)
![Python](https://img.shields.io/badge/Python-3.10%2B-111827?style=for-the-badge)
![Dependencies](https://img.shields.io/badge/Dependencies-None-0f766e?style=for-the-badge)

## The problem

Small and mid-size retailers usually reorder by gut feeling: too much stock ties up cash, too little loses sales. This tool shows how data-driven replenishment works, end to end, in about 250 lines of readable Python with no third-party packages.

## What it does

1. **Loads** daily sales history and current inventory from CSV files, with strict validation.
2. **Forecasts** each SKU with three models:
   - `moving_average` - mean of the last 7 days
   - `seasonal_average` - mean of the same weekday over the last 4 weeks
   - `ses_weekday` - exponential smoothing on de-seasonalised demand, multiplied by a weekday index
3. **Back-tests** every model on the last 14 days that it has not seen and picks the one with the lowest **WAPE** (weighted absolute percentage error; unlike MAPE it does not break on zero-sales days).
4. **Plans the reorder** using the winning forecast and the forecast error:

```text
Safety stock   = z(service level) x daily forecast error x sqrt(lead time)
Reorder point  = forecast demand during lead time + safety stock
Order quantity = forecast demand over (lead time + review period) + safety stock - (on hand + on order)
```

## Quick start

Requires Python 3.10 or later. Nothing to install.

```bash
git clone https://github.com/shajeersheikh/operations-lab.git
cd operations-lab/retail-demand-forecaster
python3 generate_sample.py            # optional: regenerate the synthetic demo data
python3 demand_forecaster.py data/sales.csv data/inventory.csv --output reorder_plan.csv
```

Example output (synthetic data):

```text
sku       best_model      wape_pct  forecast_lead_time_units  safety_stock  reorder_point  inventory_position  recommended_order_qty  order_cost_pkr  status
OIL-1L    ses_weekday     13.6      86.0                      12.3          98.3           310                 0                      0.00            OK
RICE-5KG  ses_weekday     9.3       99.8                      8.3           108.0          90                  159                    222600.00       REORDER NOW
SOAP-3PK  moving_average  23.1      12.9                      2.7           15.6           400                 0                      0.00            OK
TEA-950G  ses_weekday     5.1       102.6                     4.9           107.5          25                  186                    182280.00       REORDER NOW
```

Options: `--review-days N` (days between order reviews, default 7) and `--output FILE` (write the plan as CSV).

## Input files

`sales.csv` - one row per SKU per day. Missing days are treated as zero sales.

```text
date,sku,units_sold
2026-06-01,RICE-5KG,14
```

`inventory.csv` - one row per SKU.

```text
sku,on_hand,on_order,lead_time_days,unit_cost_pkr,service_level
RICE-5KG,90,0,5,1400,0.95
```

Each SKU needs at least 28 days of history. `service_level` must be from 0.5 up to, but not including, 1.

## Status values

| Status | Meaning |
| --- | --- |
| `REORDER NOW` | Inventory position (on hand + on order) is at or below the reorder point |
| `ORDER AT NEXT REVIEW` | Not urgent, but a purchase is needed before the next review ends |
| `OK` | Enough stock for the lead time and review period |

## Tests

```bash
python3 -m unittest discover -s test -v
```

The suite covers each model, the back-test, the reorder arithmetic against hand-calculated values, input validation, CSV export and the end-to-end demo. GitHub Actions runs it on Python 3.10 and 3.12.

## Scope and honest limitations

- This is **statistical forecasting**, not a large language model. "AI" here means learning demand patterns from data.
- The demo data is **synthetic**. Replace it with your own exports before drawing business conclusions.
- Promotions, price changes, stock-outs (censored demand), holidays and new products are not modelled.
- Safety stock assumes roughly normal forecast errors that are independent from day to day.
- Recommendations are decision support. Check supplier minimums, pack sizes, shelf life and cash before placing orders.

## Ideas for next steps

- Add holiday and promotion flags as extra features
- Add a Holt-Winters or gradient-boosting model to the back-test
- Show forecasts and the reorder plan in a small browser dashboard
- Add pack-size and minimum-order-quantity rounding

## License

Released under the [Apache License 2.0](../LICENSE).
