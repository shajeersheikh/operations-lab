"""Check the core files of a repository without running its code."""

import argparse
import json
import stat
import sys
from collections.abc import Sequence
from pathlib import Path

MAX_FILE_BYTES = 4 * 1024 * 1024


def read_text(root: Path, relative: Path) -> str:
    """Read a bounded UTF-8 file inside the selected repository."""
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError("use a relative path within the repository")
    source = (root / relative).resolve(strict=True)
    if not source.is_relative_to(root):
        raise ValueError("path resolves outside the repository")
    if not stat.S_ISREG(source.stat().st_mode):
        raise ValueError("expected a regular file")
    with source.open("rb") as stream:
        data = stream.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise ValueError("file exceeds the 4 MiB limit")
    return data.decode("utf-8-sig")


def check_repository(root: Path) -> list[str]:
    """Return problems with the README and optional npm manifest."""
    issues: list[str] = []
    if not root.is_dir():
        return ["repository path must be an existing directory"]
    try:
        if not read_text(root, Path("README.md")).strip():
            issues.append("README.md is empty")
    except (OSError, ValueError, RuntimeError) as error:
        issues.append(f"README.md: {str(error)!r}")

    manifest = root / "package.json"
    if manifest.exists() or manifest.is_symlink():
        try:
            content = json.loads(read_text(root, Path("package.json")))
            if not isinstance(content, dict):
                issues.append("package.json must contain a JSON object")
            elif "scripts" in content and (
                not isinstance(content["scripts"], dict)
                or not all(
                    isinstance(value, str) for value in content["scripts"].values()
                )
            ):
                issues.append("package.json scripts must map names to commands")
        except (OSError, ValueError, RuntimeError) as error:
            issues.append(f"package.json: {str(error)!r}")
    return issues


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, nargs="?", default=Path.cwd())
    args = parser.parse_args(argv)
    try:
        issues = check_repository(args.root.resolve(strict=True))
    except (OSError, ValueError, RuntimeError) as error:
        issues = [f"repository path: {str(error)!r}"]
    if issues:
        for issue in issues:
            print(issue, file=sys.stderr)
        return 1
    print("Repository checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
