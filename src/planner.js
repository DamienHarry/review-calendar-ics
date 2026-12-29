const engine = ReviewPlanner, transfer = CalendarExchange;
const root = $("planner");
const labels = [...root.querySelectorAll("[data-cn]")].map(el => [el, el.textContent, el.dataset.cn]);
let zh = /^zh\b/i.test(navigator.language || "");
let config, result, backup, dirty = false, revision = 0, offPreview = null;
let pageStart = 0, chosen = null, filter = "all", listPage = 0, batchId = "";
let sampleNames = false, change = null;
const palette = ["#7c60c9", "#068179", "#bb5b20", "#aa4a87", "#437ac4", "#79832c"];
const local = (en, cn) => zh ? cn : en;
const button = (text, id, action, cls = "") => {
  const b = element("button", text, cls);
  b.type = "button";
  if (id) b.id = id;
  b.onclick = action;
  return b;
};
function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function describe(el, text) {
  el.setAttribute("aria-label", text);
  el.title = text;
}
function dot(i) {
  const icon = element("i", null, "pdot");
  icon.setAttribute("aria-hidden","true");
  icon.style.setProperty("--dot", palette[i % palette.length]);
  return icon;
}
function say(text = "", isError = false) {
  $("planMessage").textContent = text;
  $("planMessage").toggleAttribute("data-error", isError);
  if (isError) $("planMessage").scrollIntoView({block:"nearest"});
}
function showError(error) {
  say(error.zh ? local(error.message,error.zh) :
      local("Unable to read this file. Use UTF-8 and check the format and size.",
            "无法读取，请检查文件格式、UTF-8 编码和大小。"), true);
}
function invalid(en, cn) {
  const e = Error(en);
  e.zh = cn;
  throw e;
}
function dayLabel(date, year = false) {
  const [y, m, d] = date.split("-");
  if (zh) return (year ? y+"年" : "") + Number(m)+"月"+Number(d)+"日";
  return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(m)-1] +
         " " + Number(d) + (year ? ", "+y : "");
}
function dateRange(a, b) {
  if (a === b) return dayLabel(a,true);
  if (a.slice(0,4) !== b.slice(0,4)) return a + " – " + b;
  return zh ? dayLabel(a,true) + " – " + dayLabel(b) : dayLabel(a) + " – " + dayLabel(b,true);
}
function standardExample() {
  return {...SAMPLE, topics:SAMPLE.topics.map((t,i) => ({...t,
    topic:zh ? ["光学","波动","电路"][i] : t.topic}))};
}
function refreshTopics() {
  const entries = [...$("topicRows").children];
  entries.forEach((row,i) => {
    const number = i+1;
    describe(row.children[1], local("Topic "+number, "科目 "+number));
    describe(row.children[2], local("Study date "+number, "学习日 "+number));
    describe(row.children[3], local("Remove topic "+number, "移除科目 "+number));
    row.children[3].disabled = entries.length === 1;
    row.children[0].style.setProperty("--dot",palette[i%palette.length]);
  });
  $("addTopic").disabled = entries.length >= 24;
}
function addRow(topic, studied) {
  const row = element("div",null,"ptopic");
  const title = element("input"), date = element("input");
  title.value = topic;
  title.maxLength = 160;
  title.spellcheck = false;
  date.type = "date";
  date.value = studied;
  const remove = button("×","", () => {
    row.remove();
    refreshTopics();
    sampleNames = false;
    invalidatePlan();
    $("addTopic").focus();
  });
  row.append(dot(0),title,date,remove);
  $("topicRows").append(row);
  return title;
}
function fill(input) {
  $("topicRows").replaceChildren();
  for (const item of input.topics) addRow(item.topic, item.studied);
  refreshTopics();
  $("planDays").value = input.days.join(", ");
  $("planFrom").value = input.from;
  $("planThrough").value = input.through;
  $("planLimit").value = input.limit;
  $("planFlex").value = input.flex;
  $("planWeekends").checked = input.skipWeekends;
  $("planOff").value = input.off.join(", ");
  $("planSpecial").value = input.exceptions.map(row => row.date+" "+row.limit).join("\n");
  overrideLabel();
}
function overrideLabel() {
  const n = $("planSpecial").value.trim().split(/\r?\n/).filter(s => s.trim()).length;
  $("limitsLabel").textContent = local("Daily overrides","单日上限调整") + (n ? " ("+n+")" : "");
}
function number(text) {
  if (!/^\d{1,4}$/.test(text)) invalid("Use whole numbers for limits and intervals.","上限和间隔请填写整数。");
  return Number(text);
}
function splitList(id) {
  return $(id).value.trim().split(/[，,\s]+/).filter(Boolean);
}
function formInputs() {
  const topics = [...$("topicRows").children].map(row => ({
    topic:row.children[1].value.trim().normalize("NFC"), studied:row.children[2].value,
  }));
  const exceptions = $("planSpecial").value.split(/\r?\n/).filter(s => s.trim()).map(line => {
    const parts = line.trim().split(/[，,\s]+/);
    if (parts.length !== 2) invalid("Enter each daily override as YYYY-MM-DD and a number.",
                                     "请在每行填写一个日期和一个数字，格式如 2028-02-28 3。");
    return {date:parts[0],limit:number(parts[1])};
  });
  return {
    format:"review-plan/1", topics, exceptions,
    from:$("planFrom").value, through:$("planThrough").value,
    days:splitList("planDays").map(number), limit:number($("planLimit").value),
    flex:number($("planFlex").value), skipWeekends:$("planWeekends").checked,
    off:splitList("planOff"),
  };
}
function clearImport() {
  offPreview = null;
  $("includeFree").checked = false;
  $("daysPreview").hidden = true;
  $("dayList").textContent = "";
}
function invalidatePlan() {
  revision++;
  clearImport();
  dirty = true;
  overrideLabel();
  $("pendingChange").hidden = false;
  $("planBadge").textContent = local("Previous result","上次结果");
  $("planBadge").removeAttribute("data-fit");
  $("planUndo").disabled = true;
  $("dayDetail").hidden = true;
  $("advisory").hidden = true;
  for (const el of root.querySelectorAll(".pexports button, #weekGrid button, .pdate button")) el.disabled = true;
  say();
}
function load(input, notice, {undo = true, example = false, keepPage = false} = {}) {
  const next = engine.solve(input);
  if (input.topics.some(t => t.topic !== t.topic.trim().normalize("NFC"))) {
    input = {...input,topics:engine.calendar(input).subjects};
  }
  revision++;
  clearImport();
  if (undo) backup = config ? {input:config, example:sampleNames} : null;
  config = input;
  result = next;
  sampleNames = example;
  change = notice;
  dirty = false;
  batchId = "";
  if (!keepPage) pageStart = 0;
  chosen = null;
  listPage = 0;
  filter = "all";
  $("planUndo").disabled = false;
  $("pendingChange").hidden = true;
  $("useNames").checked = false;
  $("advisory").hidden = false;
  fill(input);
  render();
  say();
}
function showSchedule() {
  if (matchMedia("(max-width:915px)").matches) {
    $("summaryHeading").tabIndex = -1;
    $("summaryHeading").focus({preventScroll:true});
    $("summaryHeading").scrollIntoView({block:"start"});
  }
}
function metrics() {
  const s = result.summary;
  const entries = [
    [s.assigned + " / " + s.reviews, local("Reviews placed","已排复习")],
    [s.available, local("Available slots","可用位置")],
    [s.moved, local("Shifted reviews","日期有调整")],
    ["±" + s.maxShift + local(" d"," 天"),local("Largest shift","最大调整")],
  ];
  const host = $("planMetrics");
  host.replaceChildren();
  for (const [value,label] of entries) {
    const tile = element("div");
    tile.append(element("strong",value),element("span",label));
    host.append(tile);
  }
  const badge = $("planBadge");
  badge.textContent = s.short ? local(s.short+" pending",s.short+" 次待定") : local("All placed","全部排入");
  badge.toggleAttribute("data-fit", !s.short);
}
function slots() {
  const days = result.dates.slice(pageStart,pageStart+7);
  const block = $("weekGrid");
  const height = Math.max(1,...days.flatMap(d => [d.target,d.used]));
  block.replaceChildren();
  $("rangeText").textContent = dateRange(days[0].date,days[days.length-1].date);
  $("pageBack").disabled = dirty || !pageStart;
  $("pageNext").disabled = dirty || pageStart+7 >= result.dates.length;
  for (const d of days) {
    const day = d.date;
    const box = button(null, "day-"+day, () => {
      chosen = chosen === day ? null : day;
      slots();
      $("day-"+day).focus({preventScroll:true});
    },"pday");
    box.disabled = dirty;
    const detail = local(day+" · Target "+d.target+" · Placed "+d.used+" of "+d.limit,
                         day+" · 原定 "+d.target+" 次 · 排入 "+d.used+" 次，上限 "+d.limit+" 次");
    box.title = detail;
    box.setAttribute("aria-pressed",String(day === chosen));
    box.dataset.conflict = String(!!result.proof?.days.some(slot => slot.date === day));
    const idx = new Date(day+"T00:00:00Z").getUTCDay();
    const name = local(["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][idx], "周"+"日一二三四五六"[idx]);
    const bars = element("span",null,"pbars");
    bars.setAttribute("aria-hidden","true");
    if (!d.limit && !d.target) bars.append(element("i",null,"poff"));
    else {
      for (const [v,cls] of [[d.target,"ptarget"],[d.used,"pplaced"]]) {
        const mark = element("i",null,cls);
        mark.style.height = (v/height*100)+"%";
        if (!v) mark.style.visibility = "hidden";
        bars.append(mark);
      }
    }
    box.append(element("span",name,"pweekday"), element("strong",day.slice(8)), bars,
               element("span",d.limit ? d.used + "/" + d.limit : local("Off","休息"),"pratio"));
    box.append(element('span', ' · '+detail,'psr'));
    block.append(box);
  }
  displayDay();
}

function displayDay() {
  const host = $("dayDetail");
  host.replaceChildren();
  host.hidden = !chosen || dirty;
  if (host.hidden) return;
  const d = result.dates.find(day => day.date === chosen);
  const names = key => result.rows.filter(row => row[key] === d.date)
    .map(row => config.topics[row.topic-1].topic).join(local(", ","、")) || local("None","无");
  host.append(element("strong", dayLabel(d.date,true)),
              element("p", local("Original targets  ·  ","原定　")+names("due")),
              element("p", local("Scheduled  ·  ","实排　")+names("date")));
  const actions = element("div",null,"pbar");
  const field = element("input");
  field.type = "number";
  field.min = "0"; field.max = "24"; field.step = "1";
  field.id = "dateLimit";
  field.value = d.limit;
  const label = element("label",local("Daily limit","当天上限"));
  label.htmlFor = field.id;
  const changeLimit = (reset = false) => {
    try {
      const exceptions = config.exceptions.filter(o => o.date !== d.date);
      const off = config.off.filter(date => date !== d.date);
      if (!reset) {
        const limit = number(field.value);
        if (!limit) off.push(d.date);
        else exceptions.push({date:d.date,limit});
      }
      load({...config, exceptions, off}, [dayLabel(d.date) + " updated",dayLabel(d.date)+"已调整"],
           {example:sampleNames,keepPage:true});
      $("day-"+d.date).focus({preventScroll:true});
    } catch (err) { showError(err); }
  };
  field.onkeydown = e => { if (e.key==="Enter") { e.preventDefault(); changeLimit(); } };
  actions.append(label,field,button(local("Apply","应用"),"changeLimit",() => changeLimit(),"pprimary"),
                button(local("Use default","恢复默认"),"restoreLimit",() => changeLimit(true),"plink"));
  host.append(actions);
}
function adjust(key) {
  if (dirty) return;
  try {
    const updated = engine.apply(config,result,key);
    const notice = key === "repair" ? ["Daily limits updated","已调整指定日期上限"] :
      ["New window ±"+updated.flex+" days","已允许前后挪动 "+updated.flex+" 天"];
    load(updated,notice,{example:sampleNames});
    $("planUndo").focus({preventScroll:true});
  } catch (err) { showError(err); }
}
function advise() {
  const host = $("advisory"), {proof, repair, widen, summary} = result;
  host.replaceChildren();
  host.toggleAttribute("data-fit", !proof);
  if (!proof) {
    host.append(element("h3",local("Every review fits.","全部复习都排进去了。")),
      element("p",summary.maxShift ? local("Minimum flexibility needed with these limits · ±"+summary.maxShift+" d.",
                                          "按当前上限，至少需要允许前后挪动 "+summary.maxShift+" 天。")
                                  : local("All reviews land on their target dates.","每次复习都能安排在原定当天。")));
    const actions = element("div",null,"pbar");
    actions.append(button(local("Save options","查看导出选项"),"jumpExport", () => {
      $("useNames").focus({preventScroll:true});
      $("useNames").closest(".pexports").scrollIntoView({block:"center"});
    },"pprimary"));
    if (summary.moved) actions.append(button(local("Inspect "+summary.moved+" date changes","核对 "+summary.moved+" 处调整"),"jumpMoved",() => {
      $("filter-moved").click();
      $("planFilters").scrollIntoView({block:"center"});
    }));
    host.append(actions);
  } else {
    const days = proof.days;
    const n = proof.required, m = proof.slots;
    host.append(element("h3",local(n+(n===1?" review has ":" reviews compete for ")+m+" usable "+(m===1?"slot":"slots"),
                                   n+" 次复习，只有 "+m+" 个可用位置")));
    if (!days.length) {
      host.append(element("p", local("These targets are outside the period or too close to the study date. Check the period and offsets.",
                                    "这些复习在所选期间内没有合法日期。请检查计划起止日、学习日和间隔。")));
    } else {
      const named = days.length <= 3 ? days.map(d => dayLabel(d.date) + local(" ("+d.usable+")","（"+d.usable+" 次）")).join(local(", ","、"))
                                    : local(days.length+" eligible dates",days.length+" 个候选日期");
      host.append(element("p",local("Only " + named + " can be used. Spare slots elsewhere cannot take these reviews.",
                                   "它们只能排在"+named+"。其他日期有空也无法接下这些复习。")));
    }
    const actions = element("div",null,"pbar");
    if (repair) {
      const total = repair.reduce((s, d) => s+d.add,0);
      const label = repair.length === 1 ?
        local("Add "+total+" on "+dayLabel(repair[0].date),dayLabel(repair[0].date)+"增加 "+total+" 个位置") :
        local("Add "+total+" slots on "+repair.length+" dates", "在 "+repair.length+" 天增加 "+total+" 个位置");
      actions.append(button(label,"raiseSlots",() => adjust("repair"),"pprimary"));
      if (repair.length > 1) {
        const preview = element("details");
        preview.append(element("summary",local("Preview daily limits","查看上限调整明细")));
        const ul = element("ul");
        for (const d of repair) ul.append(element("li",d.date+" · "+(d.limit-d.add)+" → "+d.limit));
        preview.append(ul);
        host.append(preview);
      }
    }
    if (widen !== null) {
      actions.append(button(local("Allow ±"+widen+" days", "允许前后挪动 "+widen+" 天"),"widenPlan",() => adjust("widen"),
                            repair ? "" : "pprimary"));
    }
    if (actions.childElementCount) host.append(actions);
    else host.append(element("p",local("Neither extra places on open days nor a ±14-day window alone will fit every review. Change the period or open another date.",
                                        "仅增加开放日上限，或仅放宽到前后 14 天，仍无法排满。可延长计划或开放其他日期。")));
    const detail = element("details");
    detail.id = "whyShort";
    detail.append(element("summary",local("Why this is the exact shortfall","为什么一定差这几个位置")));
    detail.append(element("p",local("These requests have no other legal dates. Count at most one review per topic per day, up to the daily limit.",
                                   "下列任务没有其他可选日期。每天最多采用当天可排的不同科目数与每日上限中较小的值。")));
    const list = element("ul");
    for (const id of proof.tasks) {
      const row = result.rows[id-1];
      list.append(element("li", config.topics[row.topic-1].topic+" · "+row.due+" (+"+row.offset+")"));
    }
    detail.append(list);
    if (days.length) {
      const limits = element("ul");
      for (const d of days) limits.append(element("li",d.date+local(" · limit "+d.limit+", topics "+d.distinct+" → "+d.usable,
                                                                    " · 上限 "+d.limit+"，候选科目 "+d.distinct+" → "+d.usable)));
      detail.append(limits);
    }
    detail.append(element("p", n+" − "+m+" = "+proof.short+local(" pending"," 次待定")));
    host.append(detail);
  }
  if (summary.outside) host.append(element("p",local(summary.outside+" initial targets fall outside this period and still count.",
                                                    "有 "+summary.outside+" 个原定日期落在计划之外，仍计入总数。")));
}

function showRows() {
  const filters = $("planFilters"), host = $("reviewRows");
  const summary = result.summary;
  filters.replaceChildren();
  for (const [key, text, n] of [
    ["all",local("All","全部"),summary.reviews],
    ["moved",local("Shifted","已调整"),summary.moved],
    ["missing",local("Pending","待定"),summary.short],
  ]) {
    const chip = button(text+" "+n, "filter-"+key, () => {
      filter = key;
      listPage = 0;
      showRows();
      $("filter-"+key).focus({preventScroll:true});
    });
    chip.setAttribute("aria-pressed",String(key===filter));
    filters.append(chip);
  }
  function kind(r) { return r.date === null ? "missing" : r.shift ? "moved" : "fixed"; }
  const list = result.rows.filter(r => filter==="all" || filter===kind(r)).sort((a,b) => {
    const x = a.date || a.due, y = b.date || b.due;
    return x < y ? -1 : x > y ? 1 : a.id-b.id;
  });
  host.replaceChildren();
  const columns = [local("Topic","科目"),local("Target","原定日期"),local("Scheduled","实际安排"),local("Change","变动")];
  const head = element("div",null,"prline phead");
  head.setAttribute("role","row");
  for (const col of columns) {
    const h = element("span",col);
    h.setAttribute("role","columnheader");
    head.append(h);
  }
  host.setAttribute("role",list.length ? "table" : "status");
  host.setAttribute("aria-label",local("Review list","逐项核对"));
  if (list.length) host.append(head);
  else host.append(element("p",local("No reviews in this filter.","没有符合筛选的复习。"),"phint"));
  const count = 12, start = count * listPage;
  for (const r of list.slice(start,start+count)) {
    const row = element("div",null,"prline"), title = element("span",null,"psub");
    row.dataset.task = String(r.id);
    const label = element("span",config.topics[r.topic-1].topic);
    label.append(element("small",local("Day +"+r.offset, "第 "+r.offset+" 天")));
    title.append(dot(r.topic-1),label);
    row.append(title);
    for (const [i,date] of [r.due,r.date].entries()) {
      const el = element(date ? "time":"span", date || "—", date ? "" : "pnone");
      if (date) el.dateTime = date;
      if (i === 1) el.classList.add("pactual");
      el.dataset.label = columns[i+1];
      el.setAttribute("aria-label",columns[i+1]+" "+(date || local("Pending","待定")));
      row.append(el);
    }
    const titleText = r.date === null ? local("Pending","待定") : r.shift === 0 ? local("On target","原定当天") :
      (r.shift > 0 ? "+" : "−") + Math.abs(r.shift) + local(" d"," 天");
    const status = element("span",titleText,"pkind");
    status.dataset.kind = kind(r);
    row.append(status);
    row.setAttribute("role","row");
    for (const cell of row.children) cell.setAttribute("role","cell");
    host.append(row);
  }
  const nav = $("planPages");
  nav.replaceChildren();
  if (list.length > count) {
    const prev = button(local("Previous","上一页"),"earlierList",() => { listPage--; showRows(); });
    const next = button(local("Next","下一页"),"laterList",() => { listPage++; showRows(); });
    prev.disabled = !listPage;
    next.disabled = start+count >= list.length;
    nav.append(prev,element("span",(start+1)+"–"+Math.min(start+count,list.length)+" / "+list.length),next);
  }
}

function exportLabels() {
  const save = transfer.planFile(config,$("useNames").checked,zh);
  const preview = save.topics.slice(0,3).map(item => item.topic).join(local(", ","、")) + (save.topics.length>3 ? " …" : "");
  $("namesPreview").textContent = local("Saved labels · ","保存时使用的名称　") + preview +
    (result.summary.short ? local(". Resolve pending reviews to enable .ics export.", "。排完待定复习后才能导出日历。") : "");
}
function render() {
  metrics();
  slots();
  advise();
  showRows();
  exportLabels();
  $("changeLog").hidden = !backup;
  $("changeText").textContent = change ? local(...change) : "";
  for (const el of root.querySelectorAll(".pexports button")) el.disabled = dirty;
  $("exportEvents").disabled = dirty || !!result.summary.short;
  if (dirty) {
    $("advisory").hidden = true;
    $("planBadge").textContent = local("Previous result","上次结果");
    $("planBadge").removeAttribute("data-fit");
  }
}
function language() {
  for (const [el,en,cn] of labels) el.textContent = local(en,cn);
  root.lang = local("en","zh-CN");
  $("planLang").textContent = local("中文","English");
  describe($("pageBack"),local("Previous seven days","前七天"));
  describe($("pageNext"),local("Next seven days","后七天"));
  describe($("planFile"),local("Import a JSON plan or study dates","导入 JSON 计划或学习日期"));
  describe($("offFile"),local("Choose an all-day calendar","选择全天日历"));
  if (config) {
    if (sampleNames && !dirty) {
      config = {...config, topics:standardExample().topics};
      fill(config);
    }
    refreshTopics();
    overrideLabel();
    render();
    if (offPreview) pendingDays();
  }
}
function routePlanner(event) {
  const active = location.hash === "#balance";
  $("classic").hidden = active;
  root.hidden = !active;
  document.body.classList.toggle("planning", active);
  if (active && !config) {
    language();
    load(standardExample(),null,{undo:false,example:true});
  }
  document.documentElement.lang = active && zh ? "zh-CN" : "en";
  document.title = active ? local("Balance your reviews","多科复习排期")+" · Review Calendar" : "Review Calendar";
  if (active && event?.type === "hashchange") $("planHeading").focus({preventScroll:true});
  window.scrollTo(0,0);
}
async function fileText(file, limit) {
  if (file.size > limit) invalid("This file is too large. Use JSON up to 256 KiB or ICS up to 2 MiB.",
                                   "文件过大，JSON 最多 256 KiB，ICS 最多 2 MiB。");
  const raw = await file.arrayBuffer();
  return new TextDecoder("utf-8",{fatal:true}).decode(raw);
}
function pendingDays() {
  const pending = offPreview;
  if (!pending) return;
  const preview = $("includeFree").checked ? pending.all : pending.busy;
  const updated = transfer.closeDates(pending.base,preview.dates);
  const diff = updated.off.filter(d => !pending.base.off.includes(d));
  const c = preview.counts;
  $("daysCount").textContent = local(
    "New days off "+diff.length+" · timed "+c.timed+" · free skipped "+c.free+" · outside "+c.outside+" · cancelled "+c.cancelled,
    "新增休息日 "+diff.length+" 天 · 定时 "+c.timed+" 项 · 跳过空闲 "+c.free+" 项 · 范围外 "+c.outside+" 项 · 取消 "+c.cancelled+" 项");
  $("dayList").textContent = diff.join(local(", ","、"));
  $("applyDays").disabled = !diff.length;
  $("daysPreview").hidden = false;
}

$("planFile").onchange = async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const tick = ++revision;
  clearImport();
  try {
    const raw = await fileText(file,engine.MAX_BYTES);
    if (tick !== revision) return;
    const parsed = engine.parse(raw);
    const roster = parsed?.format !== "review-plan/1";
    const input = roster ? engine.scheduleFor(engine.roster(parsed)) : parsed;
    load(input,roster ? ["Study dates opened","已导入学习日"] : ["Plan opened","已导入计划"]);
    showSchedule();
  } catch (err) { if (tick === revision) showError(err); }
};
$("offFile").onchange = async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const tick = ++revision;
  clearImport();
  try {
    const base = formInputs();
    engine.calendar(base);
    const text = await fileText(file,transfer.MAX_ICS);
    if (tick !== revision) return;
    offPreview = {
      base,
      busy: transfer.readDays(text,base.from,base.through),
      all: transfer.readDays(text,base.from,base.through,true),
    };
    pendingDays();
    say();
    $("includeFree").focus({preventScroll:true});
    $("daysPreview").scrollIntoView({block:"nearest"});
  } catch (err) { if (tick === revision) showError(err); }
};
$("includeFree").oninput = pendingDays;
$("cancelDays").onclick = () => { clearImport(); $("openDays").focus(); };
$("applyDays").onclick = () => {
  if (!offPreview) return;
  const selected = $("includeFree").checked ? offPreview.all : offPreview.busy;
  const next = transfer.closeDates(offPreview.base,selected.dates);
  try {
    load(next,["Days off applied","已应用休息日"],{example:sampleNames});
    showSchedule();
  } catch (err) { showError(err); }
};
$("planImport").onclick = () => $("planFile").click();
$("openDays").onclick = () => $("offFile").click();
$("planLang").onclick = () => {
  zh = !zh;
  if ($("planMessage").textContent) say();
  language();
  routePlanner();
  $("planLang").focus({preventScroll:true});
};
$("planSample").onclick = () => load(standardExample(),["Example loaded","已载入示例"],{example:true});
$("planUndo").onclick = () => {
  if (!backup || dirty) return;
  const prior = backup;
  backup = null;
  load(prior.input,null,{example:prior.example,undo:false});
  $("summaryHeading").tabIndex = -1;
  $("summaryHeading").focus({preventScroll:true});
};
$("pageBack").onclick = () => { pageStart = Math.max(0,pageStart-7); chosen = null; slots(); };
$("pageNext").onclick = () => { pageStart += 7; chosen = null; slots(); };
$("addTopic").onclick = () => {
  const current = $("topicRows").lastElementChild?.children[2].value || "";
  const field = addRow("",current);
  sampleNames = false;
  refreshTopics();
  invalidatePlan();
  field.focus();
};
$("planForm").oninput = event => {
  if (["includeFree","offFile"].includes(event.target.id)) return;
  if ($("topicRows").contains(event.target)) sampleNames = false;
  invalidatePlan();
};
$("planForm").onsubmit = e => {
  e.preventDefault();
  try {
    load(formInputs(),["Plan recalculated","已重新排期"],{example:sampleNames});
    showSchedule();
  } catch (err) { showError(err); }
};
$("useNames").onchange = exportLabels;
function saveOutput(kind) {
  if (dirty) return;
  try {
    const names = $("useNames").checked;
    if (kind === "calendar") {
      if (result.summary.short) return;
      if (!batchId) {
        const random = crypto.getRandomValues(new Uint8Array(16));
        batchId = [...random].map(n => n.toString(16).padStart(2,"0")).join("");
      }
      const stamp = new Date().toISOString().replace(/[-:]/g,"").slice(0,15) + "Z";
      const text = transfer.calendarFile(config,result,{names,zh,batch:batchId,stamp});
      downloadText("study-reviews.ics",text,"text/calendar;charset=utf-8");
      return;
    }
    const data = kind === "plan" ? transfer.planFile(config,names,zh) :
                 kind === "counts" ? result.summary : result;
    downloadText("review-"+kind+".json",JSON.stringify(data,null,2)+"\n","application/json");
  } catch (error) { showError(error); }
}
$("exportEvents").onclick = () => saveOutput("calendar");
$("exportPlan").onclick = () => saveOutput("plan");
$("exportAudit").onclick = () => saveOutput("schedule");
$("exportStats").onclick = () => saveOutput("counts");
$("offlineCopy").href = location.href.split("#")[0];
window.addEventListener("hashchange", routePlanner);
routePlanner();
