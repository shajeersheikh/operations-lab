"""Validate a CSV file before importing it into a business workflow."""

import argparse
import csv
import io
import sys
from collections.abc import Sequence
from pathlib import Path

from utils.repo_health import read_text


def validate_csv(text: str, expected: Sequence[str] = ()) -> int:
    """Check header names and row widths, and return the data row count."""
    if any(ord(character) < 32 and character not in "\t\r\n" for character in text):
        raise ValueError("CSV contains an unsupported control character")
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    header = [column.strip() for column in next(reader, [])]
    if not header or not all(header):
        raise ValueError("CSV must have a header with nonempty column names")
    if len(set(header)) != len(header):
        raise ValueError("CSV header contains duplicate column names")
    if expected and header != list(expected):
        raise ValueError(f"expected columns {', '.join(expected)!r}")
    count = 0
    for row in reader:
        if len(row) != len(header):
            raise ValueError(f"line {reader.line_num}: expected {len(header)} fields")
        count += 1
    if count == 0:
        raise ValueError("CSV must contain at least one data row")
    return count


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "file", type=Path, help="CSV path relative to the repository root"
    )
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--columns", nargs="+", help="expected column names in order")
    args = parser.parse_args(argv)
    try:
        root = args.root.resolve(strict=True)
        count = validate_csv(read_text(root, args.file), args.columns or ())
    except (OSError, ValueError, RuntimeError, csv.Error) as error:
        print(f"CSV check failed: {str(error)!r}", file=sys.stderr)
        return 1
    print(f"CSV check passed for {count} data rows.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
