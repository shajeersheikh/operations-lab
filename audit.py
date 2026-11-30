"""Check an exported SAP order-to-cash item flow for exceptions."""
import argparse
import csv
import sys
from collections import Counter
from pathlib import Path

COLUMNS = ("order", "item", "delivery", "pgi", "invoice", "credit_status")
OUTPUT_COLUMNS = ("order", "item", "delivery", "invoice", "finding")


def audit(source):
    with source.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        if tuple(reader.fieldnames or ()) != COLUMNS:
            raise ValueError("Expected CSV columns: " + ",".join(COLUMNS))

        for row in reader:
            if None in row or None in row.values():
                raise ValueError(f"Line {reader.line_num}: expected six fields")
            order, item, delivery, pgi, invoice, credit = (
                row[column].strip() for column in COLUMNS
            )
            pgi, credit = pgi.lower(), credit.lower()
            if not order or not item or pgi not in {"yes", "no"}:
                raise ValueError(f"Line {reader.line_num}: order, item and yes/no PGI required")
            if credit not in {"clear", "blocked", "unknown"}:
                raise ValueError(f"Line {reader.line_num}: invalid credit status")

            if credit == "blocked":
                yield order, item, delivery, invoice, "CREDIT_BLOCKED"
            if not delivery:
                yield order, item, delivery, invoice, "MISSING_DELIVERY"
            if delivery and pgi == "no":
                yield order, item, delivery, invoice, "PGI_PENDING"
            if pgi == "yes" and not delivery:
                yield order, item, delivery, invoice, "PGI_WITHOUT_DELIVERY"
            if invoice and (pgi == "no" or not delivery):
                yield order, item, delivery, invoice, "BILLING_BEFORE_CONFIRMED_PGI"
            if delivery and pgi == "yes" and not invoice:
                yield order, item, delivery, invoice, "BILLING_PENDING"


def spreadsheet_safe(value):
    """Prevent exported text from being interpreted as a spreadsheet formula."""
    text = str(value)
    if text.startswith(("=", "+", "-", "@", "\t", "\r", "\n")):
        return "'" + text
    return text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    try:
        if args.input.resolve() == args.output.resolve():
            raise ValueError("Choose a different path for the output")
        findings = list(audit(args.input))
        with args.output.open("x", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(OUTPUT_COLUMNS)
            writer.writerows(
                tuple(spreadsheet_safe(value) for value in row)
                for row in findings
            )
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(2, f"{error}\n")
    counts = Counter(finding[-1] for finding in findings)
    print(f"{len(findings)} findings written to {args.output}", file=sys.stderr)
    for label, count in sorted(counts.items()):
        print(f"{label}: {count}", file=sys.stderr)


if __name__ == "__main__":
    main()
