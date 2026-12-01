import csv
import io
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

from utils.csv_check import main, validate_csv


class CsvCheckTests(unittest.TestCase):
    def test_valid_quoted_fields_and_multiline_rows(self) -> None:
        self.assertEqual(validate_csv('sku,note\r\nA,"line 1\r\nline 2"\r\n'), 1)
        self.assertEqual(validate_csv('sku,qty\n"A,B",2\n', ("sku", "qty")), 1)

    def test_rejects_bad_headers_widths_and_controls(self) -> None:
        cases = {
            "": "header",
            "sku,sku\nA,B\n": "duplicate",
            "sku, \nA,B\n": "header",
            "sku,qty\n": "data row",
            "sku,qty\nA\n": "line 2",
            "sku\nA,B\n": "line 2",
            "sku\nA\x00\n": "control",
        }
        for text, error in cases.items():
            with self.subTest(text=text), self.assertRaisesRegex(ValueError, error):
                validate_csv(text)

    def test_rejects_unclosed_quotes_and_unexpected_columns(self) -> None:
        with self.assertRaises(csv.Error):
            validate_csv('sku\n"unclosed\n')
        with self.assertRaisesRegex(ValueError, "expected columns"):
            validate_csv("qty,sku\n2,A\n", ("sku", "qty"))

    def test_cli_validates_relative_paths(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "data.csv").write_bytes(b"\xef\xbb\xbfsku,qty\nA,2\n")
            options = ["--root", directory, "--columns", "sku", "qty"]
            stdout, stderr = io.StringIO(), io.StringIO()
            with redirect_stdout(stdout), redirect_stderr(stderr):
                self.assertEqual(main(["data.csv", *options]), 0)
                self.assertEqual(main(["../data.csv", *options]), 1)
            self.assertIn("1 data rows", stdout.getvalue())
            self.assertIn("relative path", stderr.getvalue())
