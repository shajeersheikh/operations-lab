import tempfile
import unittest
from pathlib import Path

from audit import audit, spreadsheet_safe


class AuditTests(unittest.TestCase):
    def write_csv(self, text):
        temp = tempfile.NamedTemporaryFile("w", encoding="utf-8", newline="", delete=False)
        temp.write(text)
        temp.close()
        self.addCleanup(Path(temp.name).unlink, missing_ok=True)
        return Path(temp.name)

    def test_sample_produces_nine_findings(self):
        findings = list(audit(Path("sample.csv")))
        self.assertEqual(len(findings), 9)
        self.assertIn(("000006", "000010", "", "009006", "PGI_WITHOUT_DELIVERY"), findings)

    def test_rejects_wrong_headers(self):
        path = self.write_csv("order,item\n1,10\n")
        with self.assertRaisesRegex(ValueError, "Expected CSV columns"):
            list(audit(path))

    def test_rejects_invalid_pgi_and_credit_status(self):
        path = self.write_csv("order,item,delivery,pgi,invoice,credit_status\n1,10,80,maybe,,clear\n")
        with self.assertRaisesRegex(ValueError, "yes/no PGI"):
            list(audit(path))
        path = self.write_csv("order,item,delivery,pgi,invoice,credit_status\n1,10,80,no,,mystery\n")
        with self.assertRaisesRegex(ValueError, "invalid credit status"):
            list(audit(path))

    def test_rejects_rows_with_missing_fields(self):
        path = self.write_csv("order,item,delivery,pgi,invoice,credit_status\n1,10,80,no,\n")
        with self.assertRaisesRegex(ValueError, "expected six fields"):
            list(audit(path))

    def test_spreadsheet_formula_prefixes_are_neutralized(self):
        for value in ("=1+1", "+SUM(A1:A2)", "-10", "@cmd", "\tvalue", "\nvalue"):
            self.assertEqual(spreadsheet_safe(value), "'" + value)
        self.assertEqual(spreadsheet_safe("normal text"), "normal text")


if __name__ == "__main__":
    unittest.main()
