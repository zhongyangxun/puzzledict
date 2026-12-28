#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "$*" >&2
  exit 1
}

[[ "$BUILD_RUN_ID" =~ ^[1-9][0-9]*$ && "$ARTIFACT_ID" =~ ^[1-9][0-9]*$ ]] ||
  fail "Expected numeric run and artifact IDs"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$SHA256" =~ ^[0-9a-f]{64}$ ]] ||
  fail "Expected a three-part version and lowercase SHA-256"
[[ "$PUBLISH" == true || "$PUBLISH" == false ]] || fail "Invalid publish flag"

repo="repos/$GITHUB_REPOSITORY"
tag="v$VERSION"
tag_ref="refs/tags/$tag"
zip="puzzledict-$VERSION.zip"
workdir=$(mktemp -d)
trap 'rm -rf -- "$workdir"' EXIT

# Use the attempt that produced the approved artifact, since the run may have been rerun.
artifact=$(gh api "$repo/actions/artifacts/$ARTIFACT_ID")
artifact_name=$(jq -er '.name' <<< "$artifact")
[[ "$artifact_name" =~ ^puzzledict-"$tag"-[1-9][0-9]*-attempt-([1-9][0-9]*)$ ]] ||
  fail "Artifact name does not identify a packaging attempt for $tag"
attempt=${BASH_REMATCH[1]}
build=$(gh api "$repo/actions/runs/$BUILD_RUN_ID/attempts/$attempt")
jq -e --arg attempt "$attempt" '
  .event == "workflow_dispatch" and .status == "completed" and .conclusion == "success"
  and .path == ".github/workflows/build-and-package.yml"
  and .head_repository.id == .repository.id
  and (.run_attempt | tostring) == $attempt
' <<< "$build" >/dev/null || fail "Expected a successful packaging run in this repository"
commit=$(jq -er '.head_sha' <<< "$build")
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid build commit"
run_number=$(jq -er '.run_number' <<< "$build")
jq -e --arg run "$BUILD_RUN_ID" --arg commit "$commit" --arg name "puzzledict-$tag-$run_number-attempt-$attempt" '
  (.workflow_run.id | tostring) == $run and .workflow_run.head_sha == $commit
  and .name == $name and .expired == false
' <<< "$artifact" >/dev/null || fail "Artifact does not belong to the successful packaging attempt"

target=$GITHUB_SHA
if git show-ref --verify --quiet "$tag_ref"; then
  target=$(git rev-parse "$tag_ref^{commit}")
  git merge-base --is-ancestor "$target" "$GITHUB_SHA" || fail "Existing tag is outside main history"
fi
tree=$(git rev-parse "$target^{tree}")
build_tree=$(gh api "$repo/git/commits/$commit" --jq '.tree.sha')
[[ "$build_tree" == "$tree" ]] || fail "Packaging commit and release target have different source trees"

gh api "$repo/actions/artifacts/$ARTIFACT_ID/zip" > "$workdir/artifact.zip"
unzip -q "$workdir/artifact.zip" "$zip" release.json release-notes.md -d "$workdir"
python scripts/release/package.py verify "$VERSION" "$workdir" \
  --commit "$commit" --tree "$tree" --sha256 "$SHA256"
notes="$workdir/release-notes.md"

find_release() {
  gh api --paginate "$repo/releases?per_page=100" |
    jq -cs --arg tag "$tag" 'add | map(select(.tag_name == $tag)) | first // empty'
}

check_release() {
  jq -e --arg tag "$tag" --arg notes "$(cat "$notes")" --arg zip "$zip" \
    --arg digest "sha256:$SHA256" --argjson allow_starter "${1:-false}" '
    .draft as $draft |
    .prerelease == false
    and .name == $tag
    and ((.body // "") | gsub("[\r\n]+$"; "")) == $notes
    and (.assets | length <= 1)
    and (.assets | all(
      .name == $zip and (
        (.digest == $digest and .state == "uploaded")
        or ($allow_starter and $draft == true and .state == "starter" and .size == 0)
      )
    ))
  ' <<< "$release" >/dev/null || fail "Existing release notes or asset differ from the approved candidate"
  if [[ $(jq -r '.draft' <<< "$release") == false ]]; then
    jq -e '.assets | length == 1' <<< "$release" >/dev/null ||
      fail "Existing published release is missing its approved asset"
  fi
}

release=$(find_release)
if [[ -n "$release" ]]; then
  check_release true
fi

if [[ "$PUBLISH" == false ]]; then
  echo "Dry run passed for $tag at $target with ZIP SHA-256 $SHA256" >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi

if ! git show-ref --verify --quiet "$tag_ref"; then
  main_head=$(git ls-remote --exit-code origin refs/heads/main | cut -f1)
  [[ "$main_head" == "$target" ]] || fail "main moved since the release run began"
  git push origin "$target:$tag_ref"
fi

if [[ -z "$release" ]]; then
  gh release create "$tag" --verify-tag --draft --title "$tag" --notes-file "$notes"
  release=$(find_release)
  check_release
fi

if [[ $(jq -r '.draft' <<< "$release") == true ]]; then
  # A failed upload can leave an empty starter asset that blocks another upload.
  starter_id=$(jq -r '.assets[] | select(.state == "starter") | .id' <<< "$release")
  if [[ -n "$starter_id" ]]; then
    [[ "$starter_id" =~ ^[1-9][0-9]*$ ]] || fail "Invalid starter asset ID"
    gh api --method DELETE "$repo/releases/assets/$starter_id"
  fi
  if [[ -n "$starter_id" || $(jq '.assets | length' <<< "$release") == 0 ]]; then
    gh release upload "$tag" "$workdir/$zip"
    release=$(find_release)
    check_release
  fi
  jq -e '.assets | length == 1' <<< "$release" >/dev/null || fail "Approved ZIP was not uploaded"
  gh release edit "$tag" --draft=false
fi

release=$(find_release)
check_release
jq -e '.draft == false' <<< "$release" >/dev/null || fail "Release is still a draft"
url=$(jq -er '.html_url' <<< "$release")
echo "[$tag]($url) published from $target with ZIP SHA-256 $SHA256" >> "$GITHUB_STEP_SUMMARY"
