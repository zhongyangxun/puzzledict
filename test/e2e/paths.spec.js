import { expect, test } from './extension.js';

const sentence = 'She paused… then left.';
const query = 'She paused... then left.';
const translation = '她停顿了一下，然后离开了。';
const translateCall = ['/translate', { text: query }];
const lookupCall = (lookup_key) => ['/lookup', { lookup_key }];

test(
  '双击本地词，显示释义和词根区域，关闭后清除选区',
  { tag: '@smoke' },
  async ({ app, page }) => {
    await app.lookup('interesting', 'double');
    await app.panel('.word').toBe('interesting');
    await app.panel('.def-text').toContain('有趣');
    await app.panel('.phonetic').toMatch(/^\/.+\/$/);
    await app.panel('.root-item').toMatch(/\S/);
    await app.panel('.composition').toMatch(/\S/);
    expect(app.calls).toEqual([]);
    await app.click('.dict-section .close-btn');
    await expect(page.locator('#puzzledict-panel')).toHaveCSS(
      'display',
      'none',
    );
    expect(await page.evaluate(() => getSelection().toString())).toBe('');
  },
);

test('查词时直接显示全部主释义', { tag: '@smoke' }, async ({ app }) => {
  await app.lookup('well');
  await app.panel('.def-row:nth-child(4) .pos-label').toBe('adv.');
  await app.panel('.def-row:nth-child(5) .pos-label').toBe('interj.');

  await app.outside();
  await app.lookup('like');
  await app.panel('.def-row:nth-child(5) .pos-label').toBe('prep.');
  await app.panel('.def-row:nth-child(6) .def-text').toBe('可能');

  await app.outside();
  await app.lookup('off');
  await app.panel('.def-row:nth-child(7) .def-text').toContain('清屏命令');
  expect(app.calls).toEqual([]);
});

test('选中中文为主的文本或纯数字符号，不显示图标', async ({ app }) => {
  for (const sample of ['这个 word 的意思', '2026 · ±≈→']) {
    await app.select(sample);
    // The extension handles mouseup in a later task. Do not assert before that task.
    await app.frames();
    expect(await app.logo()).toBeNull();
  }
  expect(app.calls).toEqual([]);
  expect(app.warmups).toEqual([]);
  await app.lookup('hello');
  await app.panel('.word').toBe('hello');
});

test('不规则动词与变体走本地词库，重新划词会重置面板', async ({ app }) => {
  await app.lookup('go');
  await app.panel('.forms-text').toMatch(/过去式 went.*过去分词 gone/);
  await app.outside();
  await app.lookup('went');
  await app.panel('.word').toBe('went');
  await app.panel('.variant-info').toBe('go 的过去式');
  await app.panel('.forms-text').toBeNull();
  await app.panel('.def-row:nth-child(3) .def-text').toBeNull();
  expect(app.calls).toEqual([]);
});

test('本地缺词或清洗后无释义时，只借用原型中匹配的词性', async ({ app }) => {
  const cases = [
    ['meant', 'mean 的过去式/过去分词', 'vt.', '意谓', 'vi.'],
    ['stuck', 'stick 的过去式/过去分词', 'vt.', '插进', 'vi.'],
    ['leaves', 'leaf 的复数形式', 'n.', '树叶', null],
  ];
  for (const [word, hint, firstPos, gloss, secondPos] of cases) {
    await app.lookup(word);
    await app.panel('.word').toBe(word);
    await app.panel('.variant-info').toBe(hint);
    await app.panel('.def-row:nth-child(1) .pos-label').toBe(firstPos);
    await app.panel('.def-row:nth-child(1) .def-text').toContain(gloss);
    await app.panel('.def-row:nth-child(2) .pos-label').toBe(secondPos);
    await app.panel('.def-row:nth-child(3) .def-text').toBeNull();
    if (word === 'stuck') await app.panel('.phonetic').toBe('/stʌk/');
    await app.outside();
  }
  await app.lookup('mean');
  await app.panel('.def-row:nth-child(1) .pos-label').toBe('a.');
  expect(app.calls).toEqual([]);
});

test('保留变体自身释义，并从原型补充缺失的词性', async ({ app }) => {
  const cases = [
    ['written', '书面的, 写成文字的', 2, '书写'],
    ['said', '上述的', 2, '说, 讲'],
    ['closed', '关闭的, 限于少数人的', 3, '关, 结束'],
  ];
  for (const [word, adjective, verbRow, verb] of cases) {
    await app.lookup(word);
    await app.panel('.def-row:nth-child(1) .pos-label').toBe('a.');
    await app.panel('.def-row:nth-child(1) .def-text').toBe(adjective);
    if (word === 'closed') {
      await app.panel('.def-row:nth-child(2) .def-text').toContain('关闭指令');
    }
    await app.panel(`.def-row:nth-child(${verbRow}) .pos-label`).toBe('vt.');
    await app.panel(`.def-row:nth-child(${verbRow}) .def-text`).toContain(verb);
    await app
      .panel(`.def-row:nth-child(${verbRow + 1}) .pos-label`)
      .toBe('vi.');
    await app.panel(`.def-row:nth-child(${verbRow + 2}) .def-text`).toBeNull();
    await app.outside();
  }
  await app.lookup('harder');
  await app.panel('.def-row:nth-child(1) .def-text').toContain('更难的');
  await app.panel('.def-row:nth-child(2) .pos-label').toBe('adv.');
  await app.panel('.def-row:nth-child(3) .def-text').toBeNull();
  await app.outside();
  await app.lookup('found');
  await app.panel('.def-row:nth-child(1) .def-text').toBe('建立, 创立, 铸造');
  await app.panel('.def-row:nth-child(2) .def-text').toBeNull();
  expect(app.calls).toEqual([]);
});

test('词形提示采用原型确认后的去重结果，与是否补充释义无关', async ({
  app,
}) => {
  await app.lookup('programming');
  await app.panel('.variant-info').toBe('program 的现在分词');
  await app.panel('.def-row:nth-child(1) .pos-label').toBe('n.');
  await app.panel('.def-row:nth-child(3) .pos-label').toBe('vt.');

  await app.outside();
  await app.lookup('ruined');
  await app.panel('.variant-info').toBe('ruine 的过去式/过去分词');
  await app.panel('.def-text').toBe('毁灭的, 没落的, 荒废的');
  await app.panel('.def-row:nth-child(2) .def-text').toBeNull();
  expect(app.calls).toEqual([]);
});

test('远端及缓存中的词形说明与面板提示重复时只显示一次', async ({ app }) => {
  app.reply(200, {
    word: 'bicycled',
    translation: 'bicycle 的过去分词和过去式',
    phonetic: '',
    exchange: '0:bicycle/1:pd',
  });
  for (let i = 0; i < 2; i++) {
    if (i) await app.visit();
    await app.lookup('bicycled');
    await app.panel('.variant-info').toBe('bicycle 的过去式/过去分词');
    await app.panel('.def-text').toBeNull();
    expect(app.calls).toEqual([lookupCall('bicycled')]);
  }
});

test('本地词形说明省略“的”时，只显示标准词形提示', async ({ app }) => {
  await app.lookup('bound');
  await app.panel('.variant-info').toBe('bind 的过去分词/过去式');
  await app.panel('.def-row:nth-child(5) .def-text').toBe('[计] 装订的');
  await app.panel('.def-row:nth-child(6) .def-text').toBeNull();
  expect(app.calls).toEqual([]);
});

test('本地变体移除词形括注并保留释义中的中文括注', async ({ app }) => {
  await app.lookup('policing');
  await app.panel('.variant-info').toBe('police 的现在分词');
  await app
    .panel('.def-text')
    .toBe('（警察、军队等）巡查; 维护治安; （委员会等）监督; 管制');

  await app.outside();
  await app.lookup('promised');
  await app.panel('.def-row:nth-child(1) .pos-label').toBe('vt.& vi.');
  await app.panel('.def-row:nth-child(1) .def-text').toBe('承诺; 允诺; 答应');

  await app.outside();
  await app.lookup('changing');
  await app.panel('.def-text').toBe('交换；兑换；改变');
  expect(app.calls).toEqual([]);
});

test('远端词形说明与面板提示不同则保留', async ({ app }) => {
  app.reply(200, {
    word: 'bicycled',
    translation: 'bicycle 的过去式',
    phonetic: '',
    exchange: '0:bicycle/1:p',
  });
  await app.lookup('bicycled');
  await app.panel('.variant-info').toBe('bicycle 的过去式/过去分词');
  await app.panel('.def-text').toBe('bicycle 的过去式');
  expect(app.calls).toEqual([lookupCall('bicycled')]);
});

test('远端变体首次查询和缓存复查都显示词形提示及纯释义', async ({ app }) => {
  app.reply(200, {
    word: 'cached',
    translation: 'v. 贮藏起来；隐藏起来（cache 的过去分词形式）',
    phonetic: '',
    exchange: '0:cach/1:pd/p:cached',
  });
  for (let i = 0; i < 2; i++) {
    if (i) await app.visit();
    await app.lookup('cached');
    await app.panel('.word').toBe('cached');
    await app.panel('.pos-label').toBe('v.');
    await app.panel('.def-text').toBe('贮藏起来；隐藏起来');
    await app.panel('.variant-info').toBe('cache 的过去式/过去分词');
    await app.panel('.forms-text').toBeNull();
    expect(app.calls).toEqual([lookupCall('cached')]);
  }
});

test('无本地索引和远端词形字段时保留原文释义', async ({ app }) => {
  app.reply(200, {
    word: 'backslid',
    translation: 'backslide的过去式',
    phonetic: '',
    exchange: '',
  });
  await app.lookup('backslid');
  await app.panel('.def-text').toBe('backslide的过去式');
  await app.panel('.variant-info').toBeNull();
  expect(app.calls).toEqual([lookupCall('backslid')]);
});

test('只移除半角括号内的词形说明', async ({ app }) => {
  app.reply(200, {
    word: 'cajoled',
    translation:
      'v. （用甜言蜜语、虚假诺言等）劝诱, 哄骗( cajole的过去式和过去分词 ); 勾引',
    phonetic: '',
    exchange: '0:cajole/1:pd',
  });
  await app.lookup('cajoled');
  await app
    .panel('.def-text')
    .toBe('（用甜言蜜语、虚假诺言等）劝诱, 哄骗; 勾引');
  await app.panel('.variant-info').toBe('cajole 的过去式/过去分词');
  expect(app.calls).toEqual([lookupCall('cajoled')]);
});

test('远端词形说明有冲突、指向其他单词或有多个原型时保留释义', async ({
  app,
}) => {
  const cases = [
    ['sates', '1:s3/0:sate', 'v. 使心满意足, 使饱享（sit 的过去式和过去分词）'],
    [
      'asphyxiated',
      '0:asphyxiate/1:dp/p:asphyxiated',
      'v. 渴望的, 有抱负的, 追求名誉或地位的( aspirant的过去式和过去分词 ); 有志向或渴望获得…的人',
    ],
    [
      'asphyxiating',
      '0:asphyxiate/1:i',
      'v. 渴望的, 有抱负的, 追求名誉或地位的( aspirant的现在分词 ); 有志向或渴望获得…的人',
    ],
    ['hld', '', 'abbr. held (hold的过去式); hold 保持; 同步; 成立'],
    [
      'cabbies',
      '0:cabby/1:s',
      'n. 出租汽车司机( cabbie的复数形式 ); 出租汽车司机( cabby的复数形式 )',
    ],
  ];
  for (const [word, exchange, translation] of cases) {
    app.reply(200, { word, translation, exchange, phonetic: '' });
    await app.lookup(word);
    await app
      .panel('.def-text')
      .toBe(translation.slice(translation.indexOf(' ') + 1));
    await app.panel('.variant-info').toBeNull();
    await app.outside();
  }
  expect(app.calls).toEqual(cases.map(([word]) => lookupCall(word)));
});

test('本地原型比较忽略大小写，词形提示保留原始大小写', async ({ app }) => {
  await app.lookup('Serbs');
  await app.panel('.variant-info').toBe('Serb 的复数形式');
  await app.panel('.def-text').toBe('塞尔维亚人');
  expect(app.calls).toEqual([]);
});

test('本地词形提示取代冲突或重复的独立说明', async ({ app }) => {
  await app.lookup('drunk');
  await app.panel('.variant-info').toBe('drink 的过去分词');
  await app.panel('.def-row:nth-child(1) .def-text').toBe('喝醉了的');
  await app.panel('.def-row:nth-child(2) .def-text').toBe('喝, 喝酒');
  await app.panel('.def-row:nth-child(3) .def-text').toBeNull();

  await app.outside();
  await app.lookup('beat');
  await app.panel('.forms-text').toMatch(/过去式 beat.*过去分词 beaten/);
  await app.panel('.def-row:nth-child(5) .def-text').toBe('[计] 拍; 节拍');
  await app.panel('.def-row:nth-child(6) .def-text').toBeNull();
  expect(app.calls).toEqual([]);
});

test('本地原型的正向词形排除错误说明，即使没有反向索引', async ({ app }) => {
  await app.lookup('past');
  await app.panel('.def-row:nth-child(3) .pos-label').toBe('prep.');
  await app.panel('.def-row:nth-child(4) .def-text').toBeNull();
  await app.panel('.variant-info').toBeNull();
  expect(app.calls).toEqual([]);
});

test('远端释义开头有空格时仍高亮词性', async ({ app }) => {
  app.reply(200, {
    word: 'inthrall',
    translation: ' vt. 奴役（等于inthral） ',
    exchange: '',
    phonetic: "in'θrɔ:l",
  });
  await app.lookup('inthrall');
  await app.panel('.pos-label').toBe('vt.');
  await app.panel('.def-text').toBe('奴役（等于inthral）');
  expect(app.calls).toEqual([lookupCall('inthrall')]);
});

test(
  '短语先查词典，重新打开网页后命中词典缓存',
  { tag: '@smoke' },
  async ({ app }) => {
    app.reply(200, {
      word: 'look up',
      translation: 'v. 查阅',
      phonetic: '',
      exchange: '',
    });
    for (let i = 0; i < 2; i++) {
      if (i) await app.visit();
      await app.lookup('look up');
      await app.panel('.word').toBe('look up');
      await app.panel('.def-text').toBe('查阅');
      expect(app.calls).toEqual([lookupCall('look up')]);
    }
  },
);

test('远端词条保留规范大小写', async ({ app }) => {
  app.reply(200, {
    word: 'PuzzleDict',
    translation: 'n. 示例词典',
    phonetic: '',
    exchange: '',
  });
  await app.lookup('puzzledict');
  await app.panel('.word').toBe('PuzzleDict');
  await app.panel('.def-text').toBe('示例词典');
  expect(app.calls).toEqual([lookupCall('puzzledict')]);
});

test(
  '整句规范化后直接翻译，显示原文、译文和复制按钮，复查读缓存',
  { tag: '@smoke' },
  async ({ app }) => {
    app.reply(200, { query, translation });
    for (let i = 0; i < 2; i++) {
      await app.lookup(sentence);
      await app.panel('.source-text').toBe(query);
      await app.panel('.translation').toBe(translation);
      await app.panel('.copy-btn').toContain('复制译文');
      expect(app.calls).toEqual([translateCall]);
      await app.click('.translate-section .close-btn');
    }
  },
);

test(
  '原型词性不符时查接口，404 后切换翻译，复查跳过两个接口',
  { tag: '@smoke' },
  async ({ app }) => {
    app.reply(404, { message: 'Word not found' });
    app.reply(200, { query: 'bicycled', translation: '骑了自行车' });
    for (let i = 0; i < 2; i++) {
      if (i) await app.visit();
      await app.lookup('bicycled');
      await app.panel('.translation').toBe('骑了自行车');
      await app.panel('.word').toBeNull();
      expect(app.calls).toEqual([
        lookupCall('bicycled'),
        ['/translate', { text: 'bicycled' }],
      ]);
    }
  },
);

test('每日配额耗尽给出提示，允许重试且不缓存错误', async ({ app }) => {
  app.reply(429, { code: 'DAILY_QUOTA_EXCEEDED' });
  await app.lookup(sentence);
  await app
    .panel('.failed-text-content')
    .toBe('每日翻译次数已用完，请明天再试');
  await app.panel('.copy-btn').toBeNull();
  await app.outside();
  app.reply(200, { query, translation });
  await app.lookup(sentence);
  await app.panel('.translation').toBe(translation);
  await app.panel('.failed-text-content').toBeNull();
  expect(app.calls).toEqual([translateCall, translateCall]);
});

test('兜底译文等于原文时保留查无结果提示，重试仍请求词典', async ({ app }) => {
  app.reply(404, { message: 'Word not found' });
  app.reply(200, { query: 'qzsample', translation: ' QZSAMPLE ' });
  await app.lookup('qzsample');
  await app.panel('.not-found-text-content').toBe('未找到相关释义');
  await app.outside();
  app.reply(200, {
    word: 'qzsample',
    translation: 'n. 示例',
    phonetic: '',
    exchange: '',
  });
  await app.lookup('qzsample');
  await app.panel('.def-text').toBe('示例');
  expect(app.calls).toEqual([
    lookupCall('qzsample'),
    ['/translate', { text: 'qzsample' }],
    lookupCall('qzsample'),
  ]);
});

test('第二次翻译先返回，旧译文不能覆盖当前结果', async ({ app, context }) => {
  const pending = Promise.withResolvers();
  app.defer(() => pending.promise);
  // Keep both queries in the same panel mode so that stale writes would be visible.
  app.reply(200, { query: 'café', translation: '咖啡' });
  try {
    await app.lookup(sentence);
    await expect.poll(() => app.calls).toEqual([translateCall]);
    await app.panel('.loading.mode-translate').not.toBeNull();
    await app.outside();
    await app.lookup('café');
    await app.panel('.translation').toBe('咖啡');
  } finally {
    pending.resolve({ status: 200, json: { query, translation } });
  }
  // Use the cache write as a completion signal before re-checking the visible UI.
  const worker = context
    .serviceWorkers()
    .find((w) => w.url().endsWith('/background.js'));
  await expect
    .poll(() =>
      worker.evaluate(
        async (key) =>
          (await chrome.storage.local.get('translate-cache'))[
            'translate-cache'
          ]?.[key]?.translation,
        query,
      ),
    )
    .toBe(translation);
  await app.frames();
  await app.panel('.source-text').toBe('café');
  await app.panel('.translation').toBe('咖啡');
  expect(app.calls).toEqual([translateCall, ['/translate', { text: 'café' }]]);
});
