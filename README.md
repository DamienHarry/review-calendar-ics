# Review Calendar

Turn a study date and your own review intervals into an interactive month view and an importable calendar. 输入学习日期和间隔天数，预览跨月复习计划，导出到手机或桌面日历。

[Open the live app](https://damienharry.github.io/review-calendar-ics/)

## Try it

Download [index.html](./index.html) and open it in a modern browser. The application runs entirely on your device, with no install, account, API key, or build step.

## Example

Choose `2028-02-28`, enter `1, 3, 7`, and build the plan. The review dates are February 29, March 2, and March 6. The arrows change the visible month. Offsets are always measured from the study date. Duplicate offsets are folded into a single event.

Import the exported `.ics` into a calendar that supports iCalendar. Events are all-day dates with an exclusive next-day end. The same topic, date and offset generate a stable event ID. Import behavior for repeated files depends on your calendar application.

## Contributing

If you find an edge case, open an issue with a small, non-sensitive input, the expected output, and the browser you used. Fixes and accessibility improvements are welcome.

## Count back from opening night

Choose **Before performance** and use the date field for the performance. Intervals `0, 1, 7` create opening night and rehearsals one and seven days before it. The month view, ordered list and exported all-day calendar use the same dates. Forward review plans remain the default.

## License

[MIT](./LICENSE).
