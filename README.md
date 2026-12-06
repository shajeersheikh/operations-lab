<div align="center">

# Operations Lab

**Practical tools for ERP workflows, retail operations, customer support, and trend analysis.**

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache--2.0-34d399?style=for-the-badge)](LICENSE)
[![Built with](https://img.shields.io/badge/Built%20with-JavaScript%20%7C%20Python-111827?style=for-the-badge)](#technology)
[![Data](https://img.shields.io/badge/Data-Synthetic-0f766e?style=for-the-badge)](#scope-and-data)

</div>

---

## Overview

Operations Lab brings together **12 lightweight browser-based tools plus a Python command-line audit utility** for practical business scenarios. The collection covers SAP SD-inspired order-to-cash checks, retail planning, and customer-support operations.

The tools are intended for learning, workflow exploration, and demonstrating how business rules can be translated into usable utilities.

## Try it in five minutes

- **SAP SD workflow** — Open `index.html` after cloning the repository. Try the **Pricing Priority Simulator** and change a condition record to see which price the simulator selects.
- **Retail planning** — Open **Stock Reorder Planner** and change supplier lead time to see how it affects the reorder point and suggested purchase.
- **CSV audit** — Run `python3 audit.py sample.csv --output findings.csv` from the repository root. The sample produces nine findings, including blocked credit and missing deliveries.

If Operations Lab helps you practice a workflow or build your own tool, star the repository to save it for later.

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

Export an interest-over-time chart from [Google Trends](https://trends.google.com/trends/) as CSV, then paste the full export into the analyzer. It skips the export's Category/Region metadata rows, supports quoted CSV headers, and compares each term's latest, peak and average index plus its change from the first period.

Enter the observation date, region, source URL, and a short evidence note alongside the CSV. Those details are carried into every result row so a copied result retains its provenance. The sample dataset is illustrative only; replace it with a real export before drawing conclusions.

**Important:** Google Trends chart values are normalized relative-interest indexes for the selected query, region and time range. They are not absolute search counts. Compare topics using the same region and time window, and cite the source export when reusing results. The tool processes a user-supplied CSV locally; it does not scrape Google, fetch live trends, or require an API key.

Latest evidence note: [6 December 2026 opportunity scan](docs/trends/2026-12-06.md). Previous scan: [5 December 2026](docs/trends/2026-12-05.md).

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
