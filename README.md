<div align="center">

# Operations Lab

**Practical tools for ERP workflows, retail operations, customer support, and trend analysis.**

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache--2.0-34d399?style=for-the-badge)](LICENSE)
[![Built with](https://img.shields.io/badge/Built%20with-JavaScript%20%7C%20Python-111827?style=for-the-badge)](#technology)
[![Data](https://img.shields.io/badge/Data-Synthetic-0f766e?style=for-the-badge)](#scope-and-data)

</div>

---

## Overview

Operations Lab brings together **11 lightweight browser-based tools plus a Python command-line audit utility** for practical business scenarios. The collection covers SAP SD-inspired order-to-cash checks, retail planning, and customer-support operations.

The tools are intended for learning, workflow exploration, and demonstrating how business rules can be translated into usable utilities.

## Project catalogue

| Tool | Business problem |
| --- | --- |
| Pricing Priority Simulator | Identify the first pricing table with a valid record |
| Credit Exposure Simulator | Estimate exposure after a new sales order |
| Invoice Split Planner | Explore individual and grouped billing scenarios |
| Invoice Cancellation Check | Evaluate a custom PGI and posting-period rule |
| Stock Reorder Planner | Estimate reorder points and purchase quantities |
| ABC Inventory Analyzer | Classify SKUs by annual consumption value |
| Udhaar Ledger | Reconcile customer credit sales and payments |
| SLA Deadline Calculator | Calculate elapsed-time response deadlines |
| Ticket Queue Capacity Planner | Estimate end-of-shift ticket backlog |
| Support QA Scorecard | Calculate weighted quality results |
| Google Trends CSV Analyzer | Compare relative search interest and topic momentum from exported Trends data |
| SAP O2C CSV Audit | Flag credit, delivery, goods-issue, and billing exceptions in CSV data |

## Google Trends CSV Analyzer

Export an interest-over-time chart from [Google Trends](https://trends.google.com/trends/) as CSV, then paste the file contents into the analyzer. It compares the latest, peak and average index values and the change from the first to last period.

**Important:** Google Trends chart values are normalized relative-interest indexes for the selected query, region and time range. They are not absolute search counts. Compare topics using the same region and time window, and cite Google Trends when reusing exported data. The tool processes a user-supplied CSV locally; it does not scrape Google or require an API key.

## Run locally

**Requirements:** Python 3 (for the local static server and optional audit CLI).

```bash
git clone https://github.com/shajeersheikh/operations-lab.git
cd operations-lab
python3 -m http.server 8000
```

Open:

- Project catalogue: http://localhost:8000/
- Order-to-cash audit: http://localhost:8000/o2c-audit.html

## SAP O2C CSV audit

The audit is also available as a Python command-line utility.

```bash
python3 audit.py sample.csv --output findings.csv
```

The included sample contains six item-flow rows and is expected to produce nine findings. Use the supplied `sample.csv` as the reference for the required CSV headers and status values.

The audit focuses on delivery-related items where goods issue is required before invoicing. Review each finding against the source transaction and the organisation's configured process before taking action.

## Retail Demand Forecaster

[`retail-demand-forecaster/`](retail-demand-forecaster/) is a dependency-free Python tool that forecasts daily SKU demand, back-tests three models and recommends reorder quantities from inventory data.

```bash
python3 retail-demand-forecaster/demand_forecaster.py retail-demand-forecaster/data/sales.csv retail-demand-forecaster/data/inventory.csv
```

## Technology

- HTML, CSS, and JavaScript for browser-based tools
- Python for the CSV audit CLI
- CSV for portable sample and audit data
- No external service connection is required for the included demonstrations

## Scope and data

- Examples use synthetic data; do not upload confidential customer, employee, or company records.
- Business rules are simplified demonstrations, not a replacement for SAP configuration or official process documentation.
- This project does not connect to a live SAP system, CRM, or ticketing platform.
- Browser-side tools process their inputs locally; the CLI reads local CSV files.

## Repository family

Related standalone tools:

- [Support Queue Planner](https://github.com/shajeersheikh/support-queue-planner)
- [Retail Stock Planner](https://github.com/shajeersheikh/retail-stock-planner)
- [Retail Price & Margin Calculator](https://github.com/shajeersheikh/retail-price-margin-calculator)
- [Customer Udhaar & Credit Manager](https://github.com/shajeersheikh/customer-udhaar-manager)

## Contributing

Contributions are welcome. Read the [contribution guidelines](CONTRIBUTING.md) before opening a pull request. Use the [bug report](.github/ISSUE_TEMPLATE/bug_report.md) or [feature request](.github/ISSUE_TEMPLATE/feature_request.md) templates to provide reproducible, useful feedback.

## Feedback

Found an issue or have a useful improvement? Open a GitHub issue with:

1. The tool and steps to reproduce the behaviour
2. A synthetic input example
3. Expected result
4. Actual result

## License

Released under the [Apache License 2.0](LICENSE).
