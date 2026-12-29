# Review Calendar

Turn a study date and your own review intervals into an interactive month view and an importable calendar. 输入学习日期和间隔天数，预览跨月复习计划，导出到手机或桌面日历。

[Open the live app](https://damienharry.github.io/review-calendar-ics/)

## Try it

Download [index.html](./index.html) and open it in a modern browser. The application runs entirely on your device, with no install, account, API key, or build step.

## Example

Choose `2028-02-28`, enter `1, 3, 7`, and build the plan. The review dates are February 29, March 2, and March 6. The arrows change the visible month. Offsets are always measured from the study date. Duplicate offsets are folded into a single event.

Import the exported `.ics` into a calendar that supports iCalendar. Events are all-day dates with an exclusive next-day end. The same topic, date and offset generate a stable event ID. Import behavior for repeated files depends on your calendar application.

## Find a date that works

1. Choose **Before performance**, set the date to `2028-03-01` and enter intervals `0, 1, 7`.
2. Expand **Check days off**, enter `2028-02-29, 2028-02-24` and build the plan. The final rehearsal lands on leap day. Moving the performance ahead by just one day would put another rehearsal on February 24.
3. Choose **2028-03-03 (+2 d)** to move every slot together. The revised dates are February 25, March 2 and March 3. Download both versions separately to compare them with [Rehearsal Delta](https://github.com/DamienHarry/rehearsal-delta).

The planner checks up to 250 unavailable dates and optionally skips weekends when proposing dates. It tests whole-plan shifts of one to fourteen calendar days in either direction, preferring smaller shifts and later dates on a tie. It displays at most four alternatives. Only scheduled dates are checked. Include `0` to check the reference date.

Nothing moves until you choose a suggestion. An export includes every listed slot, even a conflict. Unavailable dates and preferences are excluded. **The topic is visible in the event summary and encoded reversibly in the UID.** Review calendar files before sharing them.

**排除不可用日期**　输入不便安排的日期，可选避开周末。生成计划后，工具会在前后 14 天内寻找能保持所有间隔不变的新基准日。点击建议才会改期。若基准日也要参与检查，请在间隔中加入 `0`。导出包含计划内全部日期和主题，请避免公开私人日历。

## Contributing

If you find an edge case, open an issue with a small, non-sensitive input, the expected output, and the browser you used. Run `node --test calendar.test.cjs` for year boundaries, UTF-8 line folding, leap years and 150 generated availability checks.

## Count back from opening night

Choose **Before performance** and use the date field for the performance. Intervals `0, 1, 7` create opening night and rehearsals one and seven days before it. The month view, ordered list and exported all-day calendar use the same dates. Forward review plans remain the default.

## License

[MIT](./LICENSE).
