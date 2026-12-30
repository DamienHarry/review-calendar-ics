# Review Calendar · 复习日历

[多科排期示例](https://damienharry.github.io/review-calendar-ics/#balance) · [单科与演出](https://damienharry.github.io/review-calendar-ics/) · [English](README.md)

**一周有 12 个空位，为什么 9 次复习还排不完？** 输入各科学习日、复习间隔和每天上限，页面会排出尽量多的复习，标出哪些日期挤在一起，并给出能排满的调整方案。下载 [index.html](index.html) 即可离线运行。

[![3 门课都要在二月最后两天复习，闰日休息，另一日只有两个空位。](docs/week-zh.png)](https://damienharry.github.io/review-calendar-ics/#balance)

## 用一分钟找到缺口

1. 打开[示例计划](examples/week.json)，或在页面点「载入示例」。三门课都在 2028 年 2 月 27 日学完，打算在第 1、3、7 天复习，每次能前后挪动 1 天。2 月 29 日休息。
2. 展开「为什么一定差这几个位置」。首次复习不能早于学习日的次日，因此只有 28 日和 29 日符合条件，合计只有 2 个空位。3 月 3 日虽然空闲，但离首次目标太远。[时间明细](examples/proof.json)列出这 3 次复习的编号和日期。
3. 选「2 月 28 日增加 1 个位置」，9 次都能排下，只有 2 次改期。点「核对 2 处调整」查看变化。[调整后的计划](examples/adjusted.json)也可重新导入。
4. 撤销后选「允许前后挪动 2 天」，仍能排满，这次有 4 次改期，每日上限不变。两种方案都会保留 2 月 29 日的休息日。

点击图里的日期可查看原定与实排科目，并只调整当日上限。单日调整优先于周末休息规则。改过输入后，要重新排期才可保存。另见[手机预览](docs/week-mobile.png)。

## 从学习日志导入

在[示例学习日志](https://damienharry.github.io/study-session-ledger/#review)里选择科目，下载 `study-dates.json`。回到日历点「导入 JSON」，选择[学习日期清单](examples/study-dates.json)或已保存的计划。只需要科目或代号与学习日期，请保留完整日志备份供日志工具自己使用。

也可从 [FieldAtlas](https://damienharry.github.io/DamienHarry/demos/fieldatlas/#route-zh) 勾选同一天确实学过的步骤，下载学习记录。以 2028 年 2 月 27 日学完四步为例，默认生成 12 次复习。全部都能排下，其中 6 次需要挪动一天。文件使用步骤编号，请保留清单供本机对照。

新日期清单默认使用第 1、3、7 天，每天最多 2 次，可前后挪动 1 天。计划从最早学习日的次日开始，到最后一次学习后的第 8 天结束。每个间隔从对应的学习日开始计算。日期范围含首尾，范围外的原定复习也计入总数。同一科目一天最多复习一次。

## 把假期设为休息日

在「休息日」旁点「读取 .ics」，选一份日历文件，例如[三条事件样例](examples/closed.ics)。先检查新增日期，再点「设为休息日」。只会应用选定期间内的日期。给已设为开放的日期添加休息日，会替换当天的上限，可撤销。

- 只使用独立的全天事件。起点计入，结束日不计入。无结束时间时按 1 天处理。也支持以整天或整周为单位的持续时间。
- 具体到时分的预约、已取消事件、范围外的事件会单独统计。标记为空闲的全天事件默认忽略，可勾选纳入。
- 请选择 UTF-8 iCalendar 2.0 日历快照。重复的全天事件需要先展开成单次日期。不支持同一全天事件的多个版本。文件不完整或日期冲突时，会停下并保留原计划。程序不会打开附件、网址或闹钟。

## 四种导出

| 输出 | 文件包含的信息 |
| --- | --- |
| [日历 ICS](examples/adjusted.ics) | 所有已排日期、全天事件及代号。需要先排完全部复习 |
| 计划 JSON | 科目代号、学习日、间隔、每日上限与例外，供重新载入 |
| [时间明细](examples/scheduled.json) | 各次复习的原定日、实排日、位移、缺口和调整建议，按编号识别科目 |
| 仅保存统计 | 次数、可用位置、调整量等数字，省略具体日期和科目 |

日历和计划默认使用代号。勾选「在计划和日历中保留科目名称」才会带上原名称。即使不含名称，日期也可能暴露个人作息。刷新页面会清空当前排期，请先下载。

多科日历使用随机批次编号，日历事件标为空闲，不设闹钟。同一页未重新排期时重复下载会复用编号。重新排期、刷新或再次运行命令行都会建立新批次。各家日历对重复导入的处理不同，建议先在单独的日历中试用。

## 单科与演出

返回「单科与演出」。选择 2028-02-28，输入 `1, 3, 7` 即可查看跨月复习日期。选择「演出前倒排」并输入 `0, 1, 7`，可以安排演出当天和提前 1 天、7 天的排练。避开不便日期的建议会整体移动基准日，保留原有间隔。

该模式使用原来的导出格式，主题会出现在标题中，事件编号也能还原主题。导出仍包含有冲突的日期，导入前先检查。可用 [Rehearsal Delta](https://github.com/DamienHarry/rehearsal-delta) 核对两份**单科模式**导出的文件。它不用于多科日历。

## 命令行与验证

Node.js 22.12 及以上，无运行时依赖。第一条命令故意保留 1 次待定，退出码为 1。

```sh
node balance.cjs examples/week.json --format counts --check
node balance.cjs examples/week.json --adjust slots --format ics --zh -o reviews.ics
node balance.cjs examples/week.json --adjust days --format plan -o wider.json
node balance.cjs examples/study-dates.json --off examples/closed.ics
node build.cjs --check
node --test balance.test.cjs calendar.test.cjs
```

默认打印时间明细。`--adjust slots` 应用增补空位的建议，`--adjust days` 放宽可调整天数。`--names` 在计划或日历中保留科目名。`--off` 直接应用读取的全天日期，`--include-free` 同时包含标为空闲的事件。`-o` 只新建文件。正常退出 0，`--check` 有待定项退出 1，输入错误或试图导出不完整的日历退出 2。

最多 24 科，12 个不同的间隔，每个间隔 1 至 365 天。合计不超过 180 次复习，期间不超过 366 天。每天上限 1 至 24 次，单日可设零。每次最多前后挪动 14 天。JSON 文件上限 256 KiB，iCalendar 文件上限 2 MiB 和 5,000 个事件。

算法先尽量多排，再依次缩小最大调整天数、各次移动天数的平方和、安排在同一天的复习对数。每科每天最多一次。比如要排 3 门课的首次复习，每天最多能用的空位数，取当天候选科目数与当日上限的较小值。如果合计只有 2 个位置，就一定至少有 1 次待定。实际排出其余 8 次后可以证明缺口正好为 1。多个方案并列时只展示一个。复习间隔由使用者指定，算法没有推测记忆效果。

[算法与依据](docs/method.md) · [450 组穷举核对](balance.test.cjs) · [NetworkX 独立核对](verify_flow.py)。如需重跑独立核对，在单独的 Python 3.12 环境安装 NetworkX 3.7，执行 `python verify_flow.py`。修改 `src/` 中的文件后，执行 `node build.cjs` 重建页面。

[MIT 许可证](LICENSE)
