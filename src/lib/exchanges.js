import { VERB_POS_TAGS } from './verb-forms.js';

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
  const pos = line.trim().split(/\s+/, 1)[0];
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
