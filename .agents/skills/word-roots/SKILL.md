---
name: word-roots
description: 在 PuzzleDict 中生成英语词根词缀标注、复核已有拆解、重筛 checkedNoRoots 或校验 word_roots.json。适用于词源、同族词一致性和漏拆检查。
---

# PuzzleDict 词根工作流

先读[词根拆解规范](../../../docs/word-roots-spec.md)。以下命令从 PuzzleDict 仓库根目录执行。按用户指定的词表、范围和输出深度工作。默认在回复中提供结果，只有用户要求落盘或更新词库时才写入相应文件。“只看、不拆”只报告候选词与筛选范围，省略拆解及批次数据。

## 选择模式

- **generate** 从指定单词生成候选。先查两组既有记录，再按规范确定义项、核查依据并评级。按需输出批次 JSON，顶层 words 放 A 和已通过复核的 B，noRoots 放 D。待核项及证据另列。已存在的词单列为复核建议。
- **review** 读取 data/word_roots.json 的 words。先独立判断目标义项和构词边界，再逐项对照原标注。报告词、问题、依据、等级与建议，标明应保留的合理变体。按指定顺序取样，说明采用的排序。
- **rescan** 读取 _meta.checkedNoRoots。用 data/roots.json 的 examples、已有基词加词缀、常见拼写变化及复合词边界筛选，去重并保留原词形。核实后区分可收录与待核。用户只要初筛时标明候选未经逐词验证。
- **validate** 运行下方只读检查，再按规范做语言层面的筛查。用脚本按 root 汇总 meaning 差异，对照同族词，检查疑似过拆和漏拆。对可疑项核实义项和来源，分别报告结构错误与语言疑点。仅完成机器检查时明确范围。

```sh
python .agents/skills/word-roots/scripts/validate.py data/word_roots.json
```

## 写入时

先校验基线。仅新增时可用 `node scripts/merge-word-roots.js <batchFile>`，批次路径相对仓库根目录。预查冲突并核对实际新增数，脚本会跳过冲突并合并其余项。

重新分类时在内存中同步移出旧组、加入新组、重算两个计数，校验完整结果后一次替换。避免用合并脚本的 --force 做迁移，它会保留另一组的旧记录。保留无关条目、顺序和用户改动。写入前若源文件已变，基于最新内容重新核对。完成后重跑校验并核对差异。
