# AGENTS.md

## Releases

Use the [release skill](.agents/skills/release/SKILL.md) to prepare, verify, or publish a GitHub release.

## Word root annotations

Before creating, editing, or reviewing annotations, read the [word root annotation specification](docs/word-root-annotation-spec.md) in full. Follow it when breaking words down into roots and affixes, explaining morpheme meanings, or writing `composition` entries. These requirements also apply when generating or merging batches of annotations for `data/word_roots.json`.

### Checks after editing annotations

Whenever you modify `data/word_roots.json`, complete all three checks before finishing the task. Update all affected files as part of the same change.

1. Use a script to check every word in `data/high_freq_words.json`, skipping `_meta`. Count occurrences both as keys in `words` and as entries in `_meta.checkedNoRoots`. Each word must appear exactly once in total. Update `_meta.annotatedWords` and `_meta.totalWords` to match the actual counts.
2. If the total word count or the annotated word count changes, update the corresponding figures in both `README.md` and `README.zh-CN.md`.
3. Check whether `_meta.version` needs to change and update it if necessary. Update the data version, change summary, word counts, and examples in `data/README.md` as applicable.

In your final response, briefly report the validation results and list the files you updated. If the documentation is still accurate, leave it as is and explain why.

## Testing

Before handing off changes, run the tests for the broadest applicable scope.

| Change scope                                                                 | Tests to run                        |
| ---------------------------------------------------------------------------- | ----------------------------------- |
| Documentation only                                                           | No automated tests required.        |
| Other code changes                                                           | `npm test`                          |
| User interactions, dictionary lookups, or translation                        | `npm test` and `npm run test:smoke` |
| Caching, fallback behavior, asynchronous race conditions, or broad refactors | `npm test` and `npm run test:e2e`   |

Investigate failures and fix regressions introduced by your changes. Do not weaken assertions just to make a test pass.

In your final response, summarize the test results and explain why any applicable tests were skipped.
