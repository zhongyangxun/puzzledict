# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

<!-- Move items here into a new version section when cutting a release. -->

## [1.2.0] - 2026-12-29

### Changed

- Show more primary definitions in the lookup panel.
- Add word-root breakdowns for 100 more common words, bringing the total to 5,854 annotated words.

### Fixed

- Correct variant information and definitions for some word forms.
- Preserve dictionary headword capitalization in online lookup results.
- Fix the popup showing an outdated version number.

## [1.1.0] - 2026-12-07

### Added

- Display the irregular past tense and past participle forms of verbs in the query panel

### Changed

- Add an English listing name and description for the Chrome Web Store, with Chinese kept as the default locale
- Use English as the default README and keep the Chinese copy in `README.zh-CN.md`
- Link the privacy policy contact section to the feedback form

## [1.0.9] - 2026-11-13

### Fixed

- Occasional English TTS latency

## [1.0.8] - 2026-11-07

### Changed

- Expand README with motivation, usage flow, architecture, and screenshots
- In word lookup, prioritize reading from the dictionary to reduce unnecessary fallback translation cache reads
- Attribute Chrome Web Store visits from the GitHub README

### Fixed

- Dictionary lookup still requested the remote API when a fallback translation was already cached

## [1.0.7] - 2026-10-19

### Changed

- Use a store name that mentions word-root breakdown, and keep `short_name` as puzzledict
- Mention sentence lookup and high-frequency word-root breakdown in the store description

### Fixed

- Translate panel occasionally jumped from below the selection to above it after the original text was expanded

## [1.0.6] - 2026-10-05

### Changed

- Highlight word-root breakdown in the store description
- Improve English TTS listening experience

### Fixed

- Translate panel could overflow the viewport when translating long text
- Translation failure for single-letters
- Translation failure for text exceeding 600 characters (text of up to 2,000 characters is now supported)

## [1.0.5] - 2026-09-17

### Fixed

- Logo button did not appear when selected text contained typographic characters (such as °C, an ellipsis, or an emoji)

## [1.0.4] - 2026-08-31

### Changed

- Speed up lookup with connection warm-up and parallel local dictionary loads

### Fixed

- Non-lemma lookups lacked word roots even when the lemma had roots
- Pop-up logo and translate panel followed system theme instead of the page theme when the system was in dark mode
- Phonetic text sometimes showed extra junk after a semicolon (now only the primary phonetic symbol is shown)

## [1.0.3] - 2026-08-08

### Fixed

- Logo button intermittently fails to appear on SPA pages that replace `document.body`

## [1.0.2] - 2026-08-06

### Changed

- Tighten phrase / token detection so more lookups go straight to translate
  instead of a dict miss then fallback

## [1.0.1] - 2026-07-22

### Added

- Expand word-roots coverage to the top 10,000 words

### Fixed

- Keep text selection when right-clicking selected text

## [1.0.0] - 2026-07-01

### Added

- Translate selected text
- Show word roots and affixes
- Pronunciation

[Unreleased]: https://github.com/zhongyangxun/puzzledict/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/zhongyangxun/puzzledict/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.9...v1.1.0
[1.0.9]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.8...v1.0.9
[1.0.8]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.7...v1.0.8
[1.0.7]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.6...v1.0.7
[1.0.6]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.5...v1.0.6
[1.0.5]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.4...v1.0.5
[1.0.4]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/zhongyangxun/puzzledict/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/zhongyangxun/puzzledict/releases/tag/v1.0.0
