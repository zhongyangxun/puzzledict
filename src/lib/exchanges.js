import {
  COMBINED_VERB_POS_PREFIX,
  VERB_POS_TAGS,
  predictablePastForms,
  verbFormsForLookup,
} from './verb-forms.js';

/** ECDict `exchange` 字段 type → 中文名（与 data/README 一致） */
export const EXCHANGES = {
  0: { name: '原型' },
  p: { name: '过去式' },
  d: { name: '过去分词' },
  i: { name: '现在分词' },
  3: { name: '第三人称单数' },
  s: { name: '复数形式' },
  r: { name: '比较级' },
  t: { name: '最高级' },
  1: { name: '拼写变体' },
};

const variantTypes = new Map(
  Object.entries(EXCHANGES).map(([type, { name }]) => [
    name.replace(/形式$/, ''),
    type,
  ]),
);
variantTypes.set('形容词比较级', 'r');
const variantName = `(?:${[...variantTypes.keys()].join('|')})(?:形式)?`;
const variantSeparator = /\s*[和与或/／、,，]\s*/;
const variantHint = new RegExp(
  `^([a-zA-Z]+(?:[-'’][a-zA-Z]+)*)\\s*的?\\s*(${variantName}(?:${variantSeparator.source}${variantName})*)$`,
);
const bracketedText = /(?:（([^（）]*)）|\(([^()]*)\))(\s*[;；,，、]+\s*)?/g;
const posTag =
  /(?:vi\.vt|vt\.vi|s\.a|pl\.a|adj|adv|prep|conj|pron|interj|int|art|aux|abbr|num|pl|vi|vt|[nva])\./;
const posPrefix = new RegExp(
  `^${posTag.source}(?:\\s*[&/]\\s*${posTag.source})*(?=\\s|\\p{P}|$)`,
  'u',
);

function hasGloss(line) {
  return /[\p{L}\p{N}]/u.test(line.trim().replace(posPrefix, ''));
}

function parseVariantHint(text) {
  const match = text
    .trim()
    .replace(/的\s*ing形式$/, '的现在分词')
    .match(variantHint);
  if (!match) return null;

  const [, exchangeWord, names] = match;
  const types = names
    .split(variantSeparator)
    .map((name) => variantTypes.get(name.replace(/形式$/, '')));
  return { exchangeWord, types };
}

function removeVariantHints(translation, shouldRemove) {
  const lines = [];
  for (const line of translation.split('\n')) {
    if (/^abbr\./i.test(line.trimStart())) {
      lines.push(line);
      continue;
    }

    const hint = parseVariantHint(line);
    if (hint && shouldRemove(hint, true)) continue;
    const cleaned = line.replace(
      bracketedText,
      (brackets, full, half, separators, offset) => {
        const prefix = line.slice(0, offset);
        // 英文词后面的括注可能是在解释该词，例如 held (hold的过去式)。
        if (/[a-z]\s*$/i.test(prefix)) return brackets;
        const hint = parseVariantHint(full ?? half);
        if (!hint || !shouldRemove(hint)) return brackets;
        if (!prefix.trim()) return '';
        if (separators && !prefix.trim().replace(posPrefix, '')) {
          return /\s$/.test(prefix) ? '' : ' ';
        }
        return separators ?? '';
      },
    );
    if (cleaned === line || hasGloss(cleaned)) lines.push(cleaned);
  }
  return lines.join('\n').trim();
}

const pastTypes = ['p', 'd'];

function inferVariantTypes({ exchange, word }, lookupKey, lemma, types, local) {
  const fields = exchange?.split('/') ?? [];
  const recordedLemma = fields
    .find((field) => field.startsWith('0:'))
    ?.slice(2);
  const reverseTypes = fields
    .find((field) => /^1:[pdi3srt]+$/.test(field))
    ?.slice(2);
  if (!recordedLemma || !reverseTypes) return null;
  if (![...types].every((type) => reverseTypes.includes(type))) return null;

  const form = (word || lookupKey).toLowerCase();
  if (lemma === form || lemma === lookupKey.toLowerCase()) return null;
  const hasPastHint = pastTypes.some((type) => types.has(type));

  // 结构化原型不一致时，仅允许用规则过去式拼写验证远端的修正。
  if (
    recordedLemma.toLowerCase() !== lemma &&
    (local ||
      ![...types].every((type) => pastTypes.includes(type)) ||
      !predictablePastForms(lemma).has(form))
  ) {
    return null;
  }

  const orderedTypes = [
    ...pastTypes.filter(
      (type) => types.has(type) || (hasPastHint && reverseTypes.includes(type)),
    ),
    ...[...types].filter((type) => !pastTypes.includes(type)),
  ];
  return orderedTypes;
}

export function normalizeDefinition(
  definition,
  variantInfo,
  lookupKey,
  { local = false, getLocalBase = () => null } = {},
) {
  const original = definition.translation ?? '';
  // 本地调用传入的提示已经由原型的正向词形确认。
  const confirmedLocalLemma = local
    ? variantInfo?.exchangeWord.toLowerCase()
    : undefined;
  const hints = [];
  const gloss = removeVariantHints(original, (hint) => {
    hints.push(hint);
    return true;
  });
  if (!hints.length) {
    return {
      definition:
        gloss === definition.translation
          ? definition
          : { ...definition, translation: gloss },
      variantInfo,
    };
  }

  const { exchangeWord } = hints[0];
  const lemma = exchangeWord.toLowerCase();
  const singleLemma = hints.every(
    (hint) => hint.exchangeWord.toLowerCase() === lemma,
  );
  const types = new Set(hints.flatMap((hint) => hint.types));
  const hasTranslation = gloss.split('\n').some(hasGloss);
  if (!variantInfo && singleLemma && hasTranslation) {
    const inferredTypes = inferVariantTypes(
      definition,
      lookupKey,
      lemma,
      types,
      local,
    );
    if (inferredTypes) {
      variantInfo = {
        exchangeWord,
        types: inferredTypes,
        typeNames: inferredTypes.map((type) => EXCHANGES[type].name),
      };
    }
  }

  const coversHint = (hint) =>
    variantInfo?.exchangeWord.toLowerCase() ===
      hint.exchangeWord.toLowerCase() &&
    hint.types.every((type) => variantInfo.types.includes(type));
  if (!local && !hasTranslation) {
    // 远端只有词形说明时保留原文，除非面板已有等价的提示。
    const duplicate =
      hints.every(coversHint) && types.size === variantInfo.types.length;
    return {
      definition: duplicate ? { ...definition, translation: '' } : definition,
      variantInfo,
    };
  }

  const word = (definition.word || lookupKey).toLowerCase();
  const ownForms =
    local &&
    !variantInfo &&
    hints.some((hint) => hint.exchangeWord.toLowerCase() === word) &&
    gloss.split('\n').some((line) => getPosGroup(line) === 'verb')
      ? verbFormsForLookup({ word, exchange: definition.exchange })
      : null;
  const displayedSelfTypes = new Set();
  if (ownForms?.past.some((form) => form.toLowerCase() === word)) {
    displayedSelfTypes.add('p');
  }
  if (ownForms?.participle.some((form) => form.toLowerCase() === word)) {
    displayedSelfTypes.add('d');
  }

  const translation = removeVariantHints(original, (hint, standalone) => {
    if (coversHint(hint)) return true;
    if (!standalone) return false;
    const hintLemma = hint.exchangeWord.toLowerCase();
    if (confirmedLocalLemma === hintLemma) return true;
    if (hintLemma === word) {
      return hint.types.every((type) => displayedSelfTypes.has(type));
    }
    return (
      local &&
      hasTranslation &&
      hint.types.every((type) => type === 'd') &&
      contradictsLocalParticiple(getLocalBase(hintLemma), word)
    );
  });
  return { definition: { ...definition, translation }, variantInfo };
}

function contradictsLocalParticiple(base, word) {
  // 只处理过去分词。过去式的未收录异体可能有效，例如 crew。
  const forms = base?.exchange
    ?.toLowerCase()
    .split('/')
    .filter((field) => field.startsWith('d:') && field.length > 2);
  return Boolean(forms?.length && !forms.includes('d:' + word));
}

const nounTags = new Set(['n.', 'pl.']);
const adjectiveTags = new Set(['a.', 's.a.', 'pl.a.', 'adj.']);
const degreeGroups = ['adjective', 'adverb'];
const posByExchange = {
  p: ['verb'],
  d: ['verb'],
  i: ['verb'],
  3: ['verb'],
  s: ['noun'],
  r: degreeGroups,
  t: degreeGroups,
};

function getPosGroup(line) {
  const trimmed = line.trim();
  if (COMBINED_VERB_POS_PREFIX.test(trimmed)) return 'verb';
  const pos = trimmed.split(/\s+/, 1)[0];
  if (VERB_POS_TAGS.has(pos)) return 'verb';
  if (nounTags.has(pos)) return 'noun';
  if (adjectiveTags.has(pos)) return 'adjective';
  if (pos === 'adv.') return 'adverb';
  return null;
}

export function confirmVariantInfo(variantInfo, base, word) {
  if (!base?.exchange) return null;

  // 反向索引可能合并多个原型的标记，只采用当前原型明确记录的词形关系。
  const confirmedTypes = new Set(
    base.exchange
      .split('/')
      .map((item) => item.split(':'))
      .filter(([type, form]) => form === word && Object.hasOwn(EXCHANGES, type))
      .map(([type]) => type),
  );
  const types = [
    ...new Set(variantInfo.types.filter((type) => confirmedTypes.has(type))),
  ];
  if (!types.length) return null;

  return {
    ...variantInfo,
    types,
    typeNames: types.map((type) => EXCHANGES[type].name),
  };
}

export function filterBaseTranslation(
  translation,
  types,
  localTranslation = '',
) {
  const allowedGroups = new Set(
    types.flatMap((type) => posByExchange[type] ?? []),
  );
  const existingGroups = new Set(localTranslation.split('\n').map(getPosGroup));
  return translation
    .split('\n')
    .filter((line) => {
      const pos = getPosGroup(line);
      return allowedGroups.has(pos) && !existingGroups.has(pos);
    })
    .join('\n');
}
