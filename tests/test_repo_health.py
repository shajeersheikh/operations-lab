import io
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from utils.repo_health import check_repository, main, read_text


class RepositoryHealthTests(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
        (self.root / "README.md").write_text("# Example\n", encoding="utf-8")

    def test_documentation_only_repository_passes(self) -> None:
        self.assertEqual(check_repository(self.root), [])

    def test_missing_and_empty_readme(self) -> None:
        readme = self.root / "README.md"
        readme.unlink()
        self.assertIn("README.md", check_repository(self.root)[0])
        readme.write_text(" \n", encoding="utf-8")
        self.assertEqual(check_repository(self.root), ["README.md is empty"])

    def test_manifest_validation(self) -> None:
        manifest = self.root / "package.json"
        for content in ("[", "[]", '{"scripts":[]}', '{"scripts":{"test":0}}'):
            with self.subTest(content=content):
                manifest.write_text(content, encoding="utf-8")
                self.assertIn("package.json", check_repository(self.root)[0])
        manifest.write_text('{"scripts":{"test":"node --test"}}', encoding="utf-8")
        self.assertEqual(check_repository(self.root), [])

    def test_traversal_and_absolute_paths_are_rejected(self) -> None:
        for path in (Path("../README.md"), self.root / "README.md"):
            with (
                self.subTest(path=path),
                self.assertRaisesRegex(ValueError, "relative path"),
            ):
                read_text(self.root, path)

    def test_symlink_outside_root_is_rejected(self) -> None:
        nested = self.root / "nested"
        nested.mkdir()
        link = nested / "link.md"
        try:
            link.symlink_to(self.root / "README.md")
        except (OSError, NotImplementedError):
            self.skipTest("symlinks are unavailable")
        with self.assertRaisesRegex(ValueError, "outside"):
            read_text(nested, Path("link.md"))

    def test_special_path_encoding_and_size(self) -> None:
        with self.assertRaisesRegex(ValueError, "regular file"):
            read_text(self.root, Path("."))
        readme = self.root / "README.md"
        readme.write_bytes(b"\xff")
        with self.assertRaises(UnicodeError):
            read_text(self.root, Path("README.md"))
        readme.write_bytes(b"\xef\xbb\xbftext")
        self.assertEqual(read_text(self.root, Path("README.md")), "text")
        with (
            patch("utils.repo_health.MAX_FILE_BYTES", 4),
            self.assertRaisesRegex(ValueError, "limit"),
        ):
            read_text(self.root, Path("README.md"))

    def test_cli_exit_codes_and_streams(self) -> None:
        stdout, stderr = io.StringIO(), io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            self.assertEqual(main([str(self.root)]), 0)
            self.assertEqual(main([str(self.root / "missing")]), 1)
            self.assertEqual(main([str(self.root / "README.md")]), 1)
        self.assertIn("passed", stdout.getvalue())
        self.assertIn("repository path", stderr.getvalue())
