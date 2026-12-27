import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  filterBaseTranslation,
  normalizeDefinition,
} from '../src/lib/exchanges.js';

describe('filterBaseTranslation', () => {
  it('变体缺少动词释义时，补充原型的组合动词释义', () => {
    assert.equal(
      filterBaseTranslation('n. 诺言\nvt.& vi. 允诺', ['p'], 'a. 约定的'),
      'vt.& vi. 允诺',
    );
  });

  it('变体已有组合动词释义时，不重复补充原型的动词释义', () => {
    assert.equal(
      filterBaseTranslation('vt. 允诺\nvi. 有指望', ['d'], 'vi.& vt. 答应'),
      '',
    );
  });
});

describe('normalizeDefinition', () => {
  it('原型缺少对应字段或记录了该词形时，保留独立说明', () => {
    const translation = 'n. 过去\npass的过去分词';
    for (const exchange of ['p:passed/d:', 'd:passed/d:past']) {
      const result = normalizeDefinition({ translation }, null, 'past', {
        local: true,
        getLocalBase: () => ({ exchange }),
      });
      assert.equal(result.definition.translation, translation);
    }
  });

  it('原型只列出规则过去式时，仍保留可能有效的过去式异体', () => {
    const translation = 'n. 全体人员\ncrow的过去式';
    const result = normalizeDefinition({ translation }, null, 'crew', {
      local: true,
      getLocalBase: () => ({ exchange: 'p:crowed/d:crowed' }),
    });
    assert.equal(result.definition.translation, translation);
  });

  it('保留与可见词形行不等价的本地自指说明', () => {
    const exchange = 'p:beat/d:beaten';
    for (const translation of [
      'v. 打, 拍打\nbeat的过去分词',
      'n. 心跳\nbeat的过去式',
    ]) {
      const result = normalizeDefinition(
        { translation, exchange },
        null,
        'beat',
        {
          local: true,
        },
      );
      assert.equal(result.definition.translation, translation);
    }
  });
});
