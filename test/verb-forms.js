import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  formatIrregularVerbForms,
  verbFormsForLookup,
  withVerbFormRow,
} from '../src/lib/verb-forms.js';

describe('verbFormsForLookup', () => {
  it('go 返回 went / gone，并分成过去式与过去分词', () => {
    const forms = verbFormsForLookup({
      word: 'go',
      exchange: 'i:going/p:went/d:gone/3:goes',
    });

    assert.deepEqual(forms, { past: ['went'], participle: ['gone'] });
    assert.equal(
      formatIrregularVerbForms(forms),
      '过去式 went \u00B7 过去分词 gone',
    );
  });

  it('look 的 -ed 可预测，返回 null', () => {
    assert.equal(
      verbFormsForLookup({
        word: 'look',
        exchange: 'p:looked/d:looked',
      }),
      null,
    );
  });

  it('admit 双写末辅音仍可预测，返回 null', () => {
    assert.equal(
      verbFormsForLookup({
        word: 'admit',
        exchange: 'p:admitted/d:admitted',
      }),
      null,
    );
  });

  it('try 的 -ied 可预测，返回 null', () => {
    assert.equal(
      verbFormsForLookup({
        word: 'try',
        exchange: 'p:tried/d:tried',
      }),
      null,
    );
  });

  it('use 以 e 结尾加 d 可预测，返回 null', () => {
    assert.equal(
      verbFormsForLookup({
        word: 'use',
        exchange: 'p:used/d:used',
      }),
      null,
    );
  });

  it('cut 忽略 0 和 1，同形不规则合并成一行', () => {
    const forms = verbFormsForLookup({
      word: 'cut',
      exchange: 'd:cut/0:cut/1:dp/p:cut',
    });

    assert.deepEqual(forms, { past: ['cut'], participle: ['cut'] });
    assert.equal(formatIrregularVerbForms(forms), '过去式/过去分词 cut');
  });

  it('learn 保留规则的 learned 和不规则的 learnt', () => {
    assert.deepEqual(
      verbFormsForLookup({
        word: 'learn',
        exchange: 'd:learned/d:learnt/p:learned/p:learnt',
      }),
      {
        past: ['learned', 'learnt'],
        participle: ['learned', 'learnt'],
      },
    );
  });

  it('get 按 exchange 顺序保留 got 与 gotten', () => {
    assert.deepEqual(
      verbFormsForLookup({
        word: 'get',
        exchange: 'd:got/d:gotten/p:got',
      }),
      { past: ['got'], participle: ['got', 'gotten'] },
    );
  });

  it('say 过去式与过去分词同形', () => {
    const forms = verbFormsForLookup({
      word: 'say',
      exchange: 'p:said/d:said',
    });

    assert.deepEqual(forms, { past: ['said'], participle: ['said'] });
    assert.equal(formatIrregularVerbForms(forms), '过去式/过去分词 said');
  });

  it('can 只有过去式', () => {
    const forms = verbFormsForLookup({
      word: 'can',
      exchange: 'p:could',
    });

    assert.deepEqual(forms, { past: ['could'], participle: [] });
    assert.equal(formatIrregularVerbForms(forms), '过去式 could');
  });

  it('went 用 go 的 exchange，仍然不显示变形', () => {
    assert.equal(
      verbFormsForLookup({
        word: 'went',
        exchange: 'i:going/p:went/d:gone/3:goes',
        variantLemma: 'go',
      }),
      null,
    );
  });

  it('can 的反向索引指向自己，仍显示 could', () => {
    const forms = verbFormsForLookup({
      word: 'can',
      exchange: 's:cans/i:/p:could/3:can/d:',
      variantLemma: 'can',
    });

    assert.deepEqual(forms, { past: ['could'], participle: [] });
    assert.equal(formatIrregularVerbForms(forms), '过去式 could');
  });

  it('feed 虽被记成 fee 的过去式，仍显示 fed', () => {
    const forms = verbFormsForLookup({
      word: 'feed',
      exchange: 'd:fed/p:fed/i:feeding/3:feeds/1:pd/0:feed/s:feeds',
      variantLemma: 'fee',
    });

    assert.deepEqual(forms, { past: ['fed'], participle: ['fed'] });
    assert.equal(formatIrregularVerbForms(forms), '过去式/过去分词 fed');
  });

  it('lay 是 lie 的过去式，不显示 laid', () => {
    assert.equal(
      verbFormsForLookup({
        word: 'lay',
        exchange: '0:lie/1:p/d:laid/p:laid',
        variantLemma: 'lie',
      }),
      null,
    );
  });

  it('以 c 结尾加 ked 可预测，返回 null', () => {
    assert.equal(
      verbFormsForLookup({
        word: 'picnic',
        exchange: 'p:picnicked/d:picnicked',
      }),
      null,
    );
  });

  it('两列成员相同但顺序不同时合成一行', () => {
    const forms = verbFormsForLookup({
      word: 'burn',
      exchange: 'd:burnt/d:burned/p:burned/p:burnt',
    });

    assert.equal(
      formatIrregularVerbForms(forms),
      '过去式/过去分词 burned, burnt',
    );
  });

  it('缺少 exchange 时返回 null', () => {
    assert.equal(verbFormsForLookup({ word: 'go' }), null);
  });
});

describe('withVerbFormRow', () => {
  const label = '过去式 went \u00B7 过去分词 gone';

  it('插在最后一个动词词性之后', () => {
    assert.deepEqual(
      withVerbFormRow(
        [
          { pos: 'n.', text: '名词' },
          { pos: 'vi.', text: '不及物' },
          { pos: 'vt.', text: '及物' },
        ],
        label,
      ),
      [
        { type: 'gloss', pos: 'n.', text: '名词' },
        { type: 'gloss', pos: 'vi.', text: '不及物' },
        { type: 'gloss', pos: 'vt.', text: '及物' },
        { type: 'forms', text: label },
      ],
    );
  });

  it('插在动词和后面的名词之间', () => {
    assert.deepEqual(
      withVerbFormRow(
        [
          { pos: 'n.', text: '名词甲' },
          { pos: 'v.', text: '动词' },
          { pos: 'n.', text: '名词乙' },
        ],
        label,
      ),
      [
        { type: 'gloss', pos: 'n.', text: '名词甲' },
        { type: 'gloss', pos: 'v.', text: '动词' },
        { type: 'forms', text: label },
        { type: 'gloss', pos: 'n.', text: '名词乙' },
      ],
    );
  });

  it('没有动词词性时只返回释义行', () => {
    assert.deepEqual(
      withVerbFormRow(
        [
          { pos: 'n.', text: '名词' },
          { pos: 'a.', text: '形容词' },
        ],
        label,
      ),
      [
        { type: 'gloss', pos: 'n.', text: '名词' },
        { type: 'gloss', pos: 'a.', text: '形容词' },
      ],
    );
  });

  it('标签为空时只返回释义行', () => {
    assert.deepEqual(withVerbFormRow([{ pos: 'v.', text: '动词' }], ''), [
      { type: 'gloss', pos: 'v.', text: '动词' },
    ]);
  });
});
