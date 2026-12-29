"""Optional Playwright checks. All pages, calendar files and downloads are local."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
ORIGIN = "https://review.test/"
APP = (HERE / "index.html").read_bytes()


def example(file):
    return (HERE / "examples" / file).read_bytes()


def run(pw, name):
    binary = os.environ.get(name.upper()+"_PATH")
    browser = getattr(pw, name).launch(**({"executable_path": binary} if binary else {}))
    for lang, theme, width in [("en-US", "light", 1220), ("zh-CN", "dark", 390)]:
        context = browser.new_context(offline=name == "chromium", locale=lang, color_scheme=theme,
                                      viewport={"width": width, "height": 985}, accept_downloads=True)
        bad = []

        def fixture(route):
            if route.request.url == ORIGIN:
                route.fulfill(body=APP, content_type="text/html; charset=utf-8")
            else:
                bad.append(route.request.url)
                route.abort()

        context.route("**/*", fixture)
        page = context.new_page()
        page.set_default_timeout(7000)
        page.on("pageerror", lambda e: bad.append(str(e)))
        page.goto(ORIGIN)
        get, click = page.locator, page.click

        def fit():
            for w in (320, 360, 480, 675, 915, 916, 1051, width):
                page.set_viewport_size({"width": w, "height": 985})
                assert page.evaluate("document.documentElement.scrollWidth") == w, (w, name, lang)

        def download(selector):
            with page.expect_download() as event:
                click(selector)
            return event.value.path().read_bytes()

        def upload(selector, data):
            ext = "ics" if selector == "#offFile" else "json"
            get(selector).set_input_files({"name": "PRIVATE_SOURCE."+ext,
                                           "mimeType": "text/calendar" if ext == "ics" else "application/json",
                                           "buffer": data})

        expect(get("#classic")).to_be_visible()
        click("#openPlanner")
        expect(get("#planMetrics")).to_contain_text("8 / 9")
        expect(get("#weekGrid button")).to_have_count(7)
        assert get("#exportEvents").is_disabled()
        assert json.loads(download("#exportAudit")) == json.loads(example("proof.json"))
        click("#whyShort summary")
        assert get("#whyShort li").count() == 5
        fit()
        click("#filter-missing")
        assert get("#reviewRows [data-task]").count() == 1
        click("#raiseSlots")
        expect(get("#planMetrics")).to_contain_text("9 / 9")
        assert json.loads(download("#exportAudit")) == json.loads(example("scheduled.json"))
        click("#jumpMoved")
        assert get("#reviewRows [data-task]").count() == 2
        click("#planUndo")
        click("#widenPlan")
        assert get("#planFlex").input_value() == "2"
        assert json.loads(download("#exportStats"))["moved"] == 4
        click("#jumpExport")
        assert get("#useNames").evaluate("e => document.activeElement === e")
        calendar = download("#exportEvents")
        assert calendar.count(b"BEGIN:VEVENT") == 9 and calendar.count(b"TRANSP:TRANSPARENT") == 9
        assert b"Optics" not in calendar and "光学".encode() not in calendar
        get("#useNames").check()
        named = download("#exportEvents")
        assert ("Optics" if lang == "en-US" else "光学").encode() in named
        fit()
        click("#planLang")
        assert get("#planFlex").input_value() == "2"
        click("#planLang")
        click("#day-2028-02-28")
        get("#dateLimit").fill("1")
        click("#changeLimit")
        assert "2028-02-28 1" in get("#planSpecial").input_value()
        click("#planUndo")
        assert get("#planSpecial").input_value() == ""
        upload("#planFile",example("study-dates.json"))
        expect(get("#planThrough")).to_have_value("2028-03-06")
        assert not get("#useNames").is_checked()
        upload("#offFile",example("closed.ics"))
        expect(get("#dayList")).to_contain_text("2028-02-29")
        assert get("#planOff").input_value() == ""
        get("#includeFree").check()
        expect(get("#dayList")).to_contain_text("2028-03-03")
        get("#includeFree").uncheck()
        fit()
        click("#applyDays")
        assert get("#planOff").input_value() == "2028-02-29"
        expect(get("#planMetrics")).to_contain_text("8 / 9")
        upload("#offFile",example("closed.ics").replace(b"SUMMARY:Lab",b"RRULE:FREQ=YEARLY\r\nSUMMARY:Lab"))
        expect(get("#planMessage[data-error]")).to_be_visible()
        assert get("#daysPreview").is_hidden()
        upload("#planFile",b'{"notes":"PRIVATE_CONTENT"}')
        expect(get("#planMessage")).to_contain_text("study-dates/1")
        assert "PRIVATE" not in get("body").text_content()
        assert get("#planOff").input_value() == "2028-02-29"
        click("#planSample")
        click("#addTopic")
        topic = get("#topicRows div input").nth(6)
        topic.fill('<img src="x">PRIVATE_LABEL')
        assert get("#exportPlan").is_disabled() and get("#advisory").is_hidden()
        click("#planSolve")
        assert get("#reviewRows img").count() == 0
        assert "PRIVATE_LABEL" in get("#reviewRows").inner_text()
        for selector in ["#exportPlan","#exportAudit","#exportStats"]:
            assert b"PRIVATE" not in download(selector)
        get("#useNames").check()
        exported = download("#exportPlan")
        assert b"PRIVATE_LABEL" in exported
        get("#topicRows button").last.click()
        click("#planSolve")
        assert get("#topicRows input").count() == 6
        upload("#planFile",exported)
        expect(get("#topicRows input")).to_have_count(8)
        get("#planFlex").fill("15")
        click("#planSolve")
        expect(get("#planMessage[data-error]")).to_be_visible()
        assert get("#exportAudit").is_disabled()
        click("#planSample")
        get("#planDays").fill("1,2,3,4,5,6,7")
        get("#planThrough").fill("2028-04-22")
        click("#planSolve")
        click("#pageNext")
        assert get("#day-2028-03-06").count() == 1
        click("#laterList")
        assert get("#reviewRows [data-task]").count() == 9
        fit()
        click("#openClassic")
        expect(get("#classic")).to_be_visible()
        click("#openPlanner")
        expect(get("#planMetrics")).to_contain_text("21")
        assert not bad, bad
        print(name, lang, "OK · proof, both fixes, ledger, ICS preview, exports, mobile and undo", flush=True)
        context.close()
    browser.close()


if __name__ == "__main__":
    with sync_playwright() as api:
        run(api, os.environ.get("TEST_ENGINE","chromium"))
