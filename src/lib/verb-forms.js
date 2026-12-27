export const VERB_POS_TAGS = new Set([
  'v.',
  'vi.',
  'vt.',
  'vi.vt.',
  'vt.vi.',
  'aux.',
]);

export const COMBINED_VERB_POS_PREFIX =
  /^(?:vt\.\s*&\s*vi\.|vi\.\s*&\s*vt\.)(?=\s|$)/;

const parseExchange = (exchange) => {
  const past = [];
  const participle = [];
  const lemmas = [];

  for (const piece of exchange.split('/')) {
    const separator = piece.indexOf(':');
    if (separator === -1) continue;

    const type = piece.slice(0, separator);
    const value = piece.slice(separator + 1);
    if (!value) continue;

    if (type === 'p') past.push(value);
    else if (type === 'd') participle.push(value);
    else if (type === '0') lemmas.push(value);
  }

  return { past, participle, lemmas };
};

const isAnotherWordsInflection = (word, variantLemma, lemmas, forms) => {
  if (!variantLemma || variantLemma.toLowerCase() === word.toLowerCase()) {
    return false;
  }

  const key = word.toLowerCase();
  const ownLemma = lemmas.some((item) => item.toLowerCase() === key);
  const distinctForm = forms.some((item) => item.toLowerCase() !== key);
  if (ownLemma && distinctForm) return false;

  return true;
};

export const predictablePastForms = (word) => {
  const w = word.toLowerCase();
  const forms = new Set([`${w}ed`]);

  if (w.endsWith('e')) {
    forms.add(`${w}d`);
  }

  if (/[^aeiou]y$/i.test(w)) {
    forms.add(`${w.slice(0, -1)}ied`);
  }

  if (/[aeiou][^aeiouwxy]$/i.test(w)) {
    forms.add(`${w}${w.slice(-1)}ed`);
  }

  if (w.endsWith('c')) {
    forms.add(`${w}ked`);
  }

  return forms;
};

const sameMembers = (left, right) => {
  if (left.length === 0 || left.length !== right.length) return false;

  const counts = new Map();
  for (const item of left) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }

  for (const item of right) {
    const count = counts.get(item) ?? 0;
    if (count === 0) return false;
    counts.set(item, count - 1);
  }

  return true;
};

export const verbFormsForLookup = ({ word, exchange, variantLemma }) => {
  if (!word || !exchange) return null;

  const { past, participle, lemmas } = parseExchange(exchange);
  if (past.length === 0 && participle.length === 0) return null;

  if (
    isAnotherWordsInflection(word, variantLemma, lemmas, [
      ...past,
      ...participle,
    ])
  ) {
    return null;
  }

  const predictable = predictablePastForms(word);
  const allPredictable = [...past, ...participle].every((value) =>
    predictable.has(value.toLowerCase()),
  );
  if (allPredictable) return null;

  return { past, participle };
};

export const formatIrregularVerbForms = (forms) => {
  const past = forms?.past;
  const participle = forms?.participle;
  if (!past || !participle) return '';

  if (sameMembers(past, participle)) {
    return `过去式/过去分词 ${past.join(', ')}`;
  }

  const parts = [];
  if (past.length > 0) parts.push(`过去式 ${past.join(', ')}`);
  if (participle.length > 0) parts.push(`过去分词 ${participle.join(', ')}`);
  return parts.join(' \u00B7 ');
};

export const withVerbFormRow = (lines, formsLabel) => {
  const rows = lines.map(({ pos, text }) => ({ type: 'gloss', pos, text }));
  if (!formsLabel) return rows;

  let lastVerbIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    const { pos } = lines[i];
    if (VERB_POS_TAGS.has(pos) || COMBINED_VERB_POS_PREFIX.test(pos)) {
      lastVerbIndex = i;
    }
  }
  if (lastVerbIndex === -1) return rows;

  rows.splice(lastVerbIndex + 1, 0, { type: 'forms', text: formsLabel });
  return rows;
};
