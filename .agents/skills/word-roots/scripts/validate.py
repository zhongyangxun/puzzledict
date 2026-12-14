"""Read-only structural checks for PuzzleDict's complete word root dictionary."""

import argparse
import json
from pathlib import Path


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def validate(path):
    errors = []

    def unique_object(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                errors.append(f"Duplicate JSON key: {key!r}")
            result[key] = value
        return result

    data = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_object)
    if not isinstance(data, dict):
        return errors + ["Expected a JSON object"]
    words = data.get("words")
    meta = data.get("_meta")
    if not isinstance(words, dict) or not isinstance(meta, dict):
        return errors + ["Expected objects: words and _meta"]

    for word, entry in words.items():
        if not nonempty(word) or not isinstance(entry, dict):
            errors.append(f"Invalid word or entry: {word!r}")
            continue
        if "composition" in entry and not nonempty(entry["composition"]):
            errors.append(f"{word}: invalid composition")
        roots = entry.get("roots")
        if not isinstance(roots, list) or not roots:
            errors.append(f"{word}: expected non-empty roots array")
            continue
        for index, part in enumerate(roots):
            if not isinstance(part, dict) or not all(
                nonempty(part.get(key)) for key in ("root", "meaning")
            ):
                errors.append(f"{word}: invalid roots[{index}]")

    checked = meta.get("checkedNoRoots")
    if not isinstance(checked, list):
        return errors + ["Expected _meta.checkedNoRoots array"]
    seen = set()
    for index, word in enumerate(checked):
        if not nonempty(word):
            errors.append(f"Invalid checkedNoRoots[{index}]")
            continue
        if word in seen:
            errors.append(f"Duplicate checkedNoRoots word: {word}")
            continue
        if word in words:
            errors.append(f"Word in both groups: {word}")
        seen.add(word)

    counts = {"annotatedWords": len(words), "totalWords": len(seen.union(words))}
    for key, expected in counts.items():
        if type(meta.get(key)) is not int or meta[key] != expected:
            errors.append(f"_meta.{key}: expected {expected}")
    return errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dictionary", type=Path)
    args = parser.parse_args()
    try:
        issues = validate(args.dictionary)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    for issue in issues:
        print(issue)
    print(f"Structural errors: {len(issues)}")
    raise SystemExit(bool(issues))
