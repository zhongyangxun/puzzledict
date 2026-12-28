"""Create and verify the GitHub Actions release candidate."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile


def git_revision(revision):
    return subprocess.check_output(["git", "rev-parse", revision], text=True).strip()


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check_archive(path, version):
    required = {
        "manifest.json",
        "background.js",
        "content.js",
        "popup.html",
        "_locales/en/messages.json",
        "_locales/zh_CN/messages.json",
        "data/high_freq_words.json",
        "data/reverse_index.json",
        "data/word_roots.json",
        "THIRD_PARTY_NOTICES.md",
    }
    with ZipFile(path) as archive:
        entries = archive.namelist()
        if required.difference(entries) or len(entries) != len(set(entries)):
            raise ValueError("ZIP has missing or duplicate entries")
        if archive.testzip() is not None:
            raise ValueError("ZIP integrity check failed")
        manifest = json.loads(archive.read("manifest.json"))
        if manifest["version"] != version:
            raise ValueError("ZIP manifest version does not match candidate")
        for icon in manifest["icons"].values():
            if icon not in entries:
                raise ValueError(f"ZIP is missing icon {icon}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["create", "verify"])
    parser.add_argument("version")
    parser.add_argument("directory", type=Path)
    parser.add_argument("--commit")
    parser.add_argument("--tree")
    parser.add_argument("--sha256")
    args = parser.parse_args()
    if not re.fullmatch(r"(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}", args.version):
        parser.error("expected a three-part release version")
    if args.version == "0.0.0" or max(map(int, args.version.split("."))) > 65535:
        parser.error("version is outside the Chrome extension version range")

    package = args.directory / f"puzzledict-{args.version}.zip"
    metadata_file = args.directory / "release.json"
    if not (args.directory / "release-notes.md").read_text(encoding="utf-8").strip():
        raise ValueError("Release notes are empty")

    if args.mode == "create":
        dist = Path("dist")
        with ZipFile(package, "x", compression=ZIP_DEFLATED) as archive:
            for path in sorted(dist.rglob("*")):
                if path.is_file():
                    archive.write(path, path.relative_to(dist).as_posix())
        check_archive(package, args.version)
        metadata = {
            "version": args.version,
            "commit": git_revision("HEAD"),
            "tree": git_revision("HEAD^{tree}"),
            "sha256": digest(package),
        }
        metadata_file.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    else:
        expected = {
            "version": args.version,
            "commit": args.commit,
            "tree": args.tree,
            "sha256": args.sha256,
        }
        if json.loads(metadata_file.read_text(encoding="utf-8")) != expected:
            raise ValueError("Release metadata does not match the approved build and target tree")
        if digest(package) != args.sha256:
            raise ValueError("ZIP SHA-256 does not match the approved digest")
        check_archive(package, args.version)


if __name__ == "__main__":
    main()
