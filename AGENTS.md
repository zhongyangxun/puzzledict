# Word root annotations

Before creating, editing, or reviewing annotations, read the [word root annotation specification](docs/word-root-annotation-spec.md) in full. Follow it when breaking words down into roots and affixes, explaining morpheme meanings, or writing `composition` entries. These requirements also apply when generating or merging batches of annotations for `data/word_roots.json`.

## Checks after editing annotations

Whenever you modify `data/word_roots.json`, complete all three checks before finishing the task. Update all affected files as part of the same change.

1. Use a script to check every word in `data/high_freq_words.json`, skipping `_meta`. Count occurrences both as keys in `words` and as entries in `_meta.checkedNoRoots`. Each word must appear exactly once in total. Update `_meta.annotatedWords` and `_meta.totalWords` to match the actual counts.
2. If the total word count or the annotated word count changes, update the corresponding figures in both `README.md` and `README.zh-CN.md`.
3. Check whether `_meta.version` needs to change and update it if necessary. Update the data version, change summary, word counts, and examples in `data/README.md` as applicable.

In your final response, briefly report the validation results and list the files you updated. If the documentation is still accurate, leave it as is and explain why.
