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

const verbExchanges = new Set(['p', 'd', 'i', '3']);
const nounExchanges = new Set(['s']);
const adjExchanges = new Set(['r', 't']);

const VERB_POS_TAGS = new Set(['v.', 'vi.', 'vt.', 'vi.vt.', 'vt.vi.', 'aux.']);
const NOUN_POS_TAGS = new Set(['n.', 'pl.']);
const ADJ_POS_TAGS = new Set(['a.', 's.a.', 'pl.a.', 'adj.']);

// remove parts of speech from the variant information if they are not present in the definition.
export function filterVariantInfo(definition, variantInfo) {
  if (!definition || !variantInfo) return null;

  const definitionLines = definition.translation.split('\n');
  const posList = definitionLines.map((line) => line.split('.')[0] + '.');
  let allowVerb = false;
  let allowNoun = false;
  let allowAdj = false;
  for (const pos of posList) {
    if (!allowVerb && VERB_POS_TAGS.has(pos)) {
      allowVerb = true;
    }
    if (!allowNoun && NOUN_POS_TAGS.has(pos)) {
      allowNoun = true;
    }
    if (!allowAdj && ADJ_POS_TAGS.has(pos)) {
      allowAdj = true;
    }

    if (allowVerb && allowNoun && allowAdj) {
      return variantInfo;
    }
  }

  const typeSet = new Set(variantInfo.types);

  typeSet.forEach((type) => {
    if (
      (!allowVerb && verbExchanges.has(type)) ||
      (!allowNoun && nounExchanges.has(type)) ||
      (!allowAdj && adjExchanges.has(type))
    ) {
      typeSet.delete(type);
    }
  });

  if (typeSet.size === 0) {
    return null;
  }

  const newTypes = Array.from(typeSet);
  const newTypeNames = newTypes.map((type) => EXCHANGES[type]?.name);

  return {
    ...variantInfo,
    types: newTypes,
    typeNames: newTypeNames,
  };
}
