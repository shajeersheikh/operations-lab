# Operations Lab

Eleven browser tools for SAP SD, retail inventory, and customer support. Each tool includes synthetic sample data.

## Run locally

```sh
python3 -m http.server 8000
```

Open http://localhost:8000 for the project catalog and http://localhost:8000/o2c-audit.html for the CSV audit.

| Project | Workflow |
| --- | --- |
| Pricing Priority Simulator | Find the first pricing table with a valid record |
| Credit Exposure Simulator | Project exposure after a new order |
| Invoice Split Planner | Plan individual or grouped invoices |
| Invoice Cancellation Check | Evaluate a custom PGI and posting period rule |
| Stock Reorder Planner | Estimate the reorder point and purchase quantity |
| ABC Inventory Analyzer | Group products by annual consumption value |
| Udhaar Ledger | Reconcile credit sales and payments |
| SLA Deadline Calculator | Compute an elapsed-time response deadline |
| Ticket Queue Capacity Planner | Estimate the end-of-shift backlog |
| Support QA Scorecard | Calculate weighted QA results |
| SAP O2C Audit | Review credit, delivery, goods issue and billing exceptions in a CSV |

The audit also has a Python CLI. Run `python3 audit.py sample.csv --output findings.csv` to check six sample item-flow rows. The demo should produce nine findings. Use the CSV header and status values from `sample.csv` for your own exports. The audit covers delivery-related items requiring goods issue before invoicing. Source data is processed locally in the browser or CLI.

These tools use simplified business rules for demonstration. They have no SAP or CRM connection. For bug reports, include a synthetic example, the expected result and the observed result.

Apache License 2.0.
