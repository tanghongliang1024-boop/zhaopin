package com.gaojiu.career;

import android.os.SystemClock;
import android.content.Intent;
import android.view.KeyEvent;
import android.view.MotionEvent;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONArray;
import androidx.test.espresso.intent.Intents;
import static androidx.test.espresso.intent.matcher.IntentMatchers.hasAction;
import static org.junit.Assert.assertTrue;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class OfflineJourneyTest {
    // Poll actual rendering frames. Each assertion fails with its original expression.
    private void awaitPage(ActivityScenario<MainActivity> screen, String expression) throws Exception {
        CompletableFuture<Boolean> result = new CompletableFuture<>();
        long deadline = SystemClock.uptimeMillis() + 30000;
        screen.onActivity(activity -> {
            WebView web = activity.getBridge().getWebView();
            Runnable probe = new Runnable() {
                public void run() {
                    web.evaluateJavascript("Boolean(" + expression + ")", value -> {
                        // A rendered WebView can still be behind a system window on a cold start.
                        boolean ready = "true".equals(value);
                        boolean focused = web.hasWindowFocus();
                        if (ready && focused || SystemClock.uptimeMillis() >= deadline) {
                            if ("window.GaojiuAccount".equals(expression)) {
                                // Capture the same frame as the gate, before installing any account fixture.
                                android.os.Bundle state = new android.os.Bundle();
                                state.putString("gaojiuLaunch", "accountReady=" + ready + " windowFocus=" + focused
                                    + " interactive=" + activity.getSystemService(android.os.PowerManager.class).isInteractive()
                                    + " keyguardLocked=" + activity.getSystemService(android.app.KeyguardManager.class).isKeyguardLocked());
                                InstrumentationRegistry.getInstrumentation().sendStatus(2, state);
                            }
                            result.complete(ready && focused);
                        } else {
                            web.postOnAnimation(this);
                        }
                    });
                }
            };
            probe.run();
        });
        if (!result.get(35, TimeUnit.SECONDS)) {
            CompletableFuture<String> state = new CompletableFuture<>();
            screen.onActivity(activity -> {
                WebView web = activity.getBridge().getWebView();
                android.webkit.WebBackForwardList history = web.copyBackForwardList();
                StringBuilder paths = new StringBuilder();
                for (int i = 0; i < history.getSize(); i++) {
                    paths.append(android.net.Uri.parse(history.getItemAtIndex(i).getUrl()).getPath()).append(" ");
                }
                String frame = web.getUrl() + " windowFocus=" + web.hasWindowFocus() + " history[" + history.getCurrentIndex() + "] " + paths;
                web.evaluateJavascript("JSON.stringify({ready:document.readyState,focus:document.activeElement?.id,"
                    + "dialog:document.querySelector('dialog[open]')?.id,heading:document.querySelector('h1')?.textContent})",
                    dom -> state.complete(frame + " DOM " + dom));
            });
            throw new AssertionError(expression + " at " + state.get(5, TimeUnit.SECONDS));
        }
    }

    private void click(ActivityScenario<MainActivity> screen, String selector) throws Exception {
        touch(centerOf(screen, selector));
    }

    private float[] centerOf(ActivityScenario<MainActivity> screen, String selector) throws Exception {
        return centerOf(screen, selector, true);
    }

    private float[] centerOf(ActivityScenario<MainActivity> screen, String selector, boolean scroll) throws Exception {
        String visible = "Array.from(document.querySelectorAll('" + selector + "')).find(e => e.getClientRects().length)";
        return centerOfElement(screen, visible, scroll);
    }

    private float[] centerOfElement(ActivityScenario<MainActivity> screen, String visible, boolean scroll) throws Exception {
        awaitPage(screen, visible);
        CompletableFuture<float[]> point = new CompletableFuture<>();
        screen.onActivity(activity -> {
            WebView web = activity.getBridge().getWebView();
            String center = "(() => {const e=" + visible + ";" + (scroll ? "e.scrollIntoView({block:'center'});" : "")
                + "const r=e.getBoundingClientRect();return [(r.left+r.width/2)/innerWidth,(r.top+r.height/2)/innerWidth]})()";
            web.evaluateJavascript(center, value -> {
                try {
                    JSONArray coordinates = new JSONArray(value);
                    int[] offset = new int[2];
                    web.getLocationOnScreen(offset);
                    point.complete(new float[]{offset[0]+(float)coordinates.getDouble(0)*web.getWidth(),
                                               offset[1]+(float)coordinates.getDouble(1)*web.getWidth()});
                } catch (Exception error) { point.completeExceptionally(error); }
            });
        });
        return point.get(5, TimeUnit.SECONDS);
    }

    private void touch(float[] xy) {
        long start = SystemClock.uptimeMillis();
        for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
            pointer(xy, start, action);
        }
    }

    private void pointer(float[] xy, long start, int action) {
        MotionEvent.PointerProperties finger = new MotionEvent.PointerProperties();
        finger.id = 0;
        finger.toolType = MotionEvent.TOOL_TYPE_FINGER;
        MotionEvent.PointerCoords pos = new MotionEvent.PointerCoords();
        pos.x = xy[0];
        pos.y = xy[1];
        pos.pressure = action == MotionEvent.ACTION_UP ? 0f : 1f;
        pos.size = 1f;
        MotionEvent event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, 1,
            new MotionEvent.PointerProperties[]{finger}, new MotionEvent.PointerCoords[]{pos},
            0, 0, 1f, 1f, 0, 0, android.view.InputDevice.SOURCE_TOUCHSCREEN, 0);
        try { InstrumentationRegistry.getInstrumentation().sendPointerSync(event); }
        finally { event.recycle(); }
    }

    private String tapSnapshot(ActivityScenario<MainActivity> screen) throws Exception {
        CompletableFuture<String> text = new CompletableFuture<>();
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const t=window.lateMajor,b=t?.button,r=b?.getBoundingClientRect();"
            + "return {events:t?.events,armed:t?.armed,held:t?.held,records:document.querySelectorAll('.rec-fetch').length,touch:t?.touch,clicked:t?.clicked,"
            + "x:t?.x,y:t?.y,pressedTop:t?.top,now:r?.top,connected:b?.isConnected,"
            + "hit:b?.contains(document.elementFromPoint(t.x||0,t.y||0)),state:b?.getAttribute('aria-pressed'),"
            + "picker:!!document.querySelector('.md-picker[open]'),width:innerWidth,height:innerHeight,"
            + "years:[...document.querySelectorAll('.md-year')].map(e=>e.dataset.year),"
            + "law2025:document.querySelector('.md-year[data-year=\"2025\"]')?.innerText.includes('2614名'),"
            + "status:document.querySelector('.md-history')?.innerText.slice(-22)}})()", text::complete));
        return text.get(5, TimeUnit.SECONDS);
    }

    // Gate delivery only. Use local release data, and release on a trusted WebView pointerdown.
    private void delayHistory(ActivityScenario<MainActivity> screen, boolean both) throws Exception {
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const api=GaojiuAdmissionsFacts,read=api.recommendationData;"
            + "const t=window.lateMajor={held:{}};const hold=new Promise(resolve=>t.release=resolve);"
            + "api.recommendationData=async(...args)=>{const value=await read(...args);"
            + "if(args[0]==='湖南'&&(" + (both ? "[2024,2025]" : "[2025]")
            + ".includes(Number(args[1])))&&args[2]?.includes('admission')){t.held[args[1]]=true;await hold}"
            + "return value};t.restore=()=>{api.recommendationData=read};GaojiuAdmissions.render()})()", null));
        awaitPage(screen, "window.lateMajor && document.querySelector('[data-rec-search]')");
    }

    private void pressThroughHistory(ActivityScenario<MainActivity> screen, String selector,
                                     String loaded, String expectation) throws Exception {
        float[] point = centerOf(screen, selector);
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const t=lateMajor,b=document.querySelector('" + selector + "');t.button=b;"
            + "t.events=[];const watch=new AbortController();for(const type of ['touchstart','pointerdown','pointerup','pointercancel','click'])"
            + "window.addEventListener(type,e=>t.events.push([type,e.target.tagName,e.target.closest('button')?.className,"
            + "e.pointerType,e.isTrusted,Math.round(e.clientX),Math.round(e.clientY)]),{capture:true,signal:watch.signal});"
            + "b.addEventListener('pointerdown',e=>{t.touch=e.isTrusted&&e.pointerType==='touch';"
            + "t.x=e.clientX;t.y=e.clientY;t.top=b.getBoundingClientRect().top;t.release()},{once:true});"
            + "b.addEventListener('click',e=>{t.clicked=e.isTrusted;"
            + "requestAnimationFrame(()=>{watch.abort();t.settled=true})},{once:true});t.armed=true})()", null));
        awaitPage(screen, "lateMajor.armed===true && (()=>{const b=lateMajor.button,r=b.getBoundingClientRect();"
            + "return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()");
        checkpoint("target " + point[0] + "," + point[1] + " " + tapSnapshot(screen));
        long down = SystemClock.uptimeMillis();
        pointer(point, down, MotionEvent.ACTION_DOWN);
        try {
            awaitPage(screen, "lateMajor.touch===true");
            checkpoint("trusted native press received " + tapSnapshot(screen));
            awaitPage(screen, loaded);
            checkpoint(expectation);
            String held = tapSnapshot(screen);
            checkpoint("before release " + held);
            org.json.JSONObject state = new org.json.JSONObject(held);
            assertTrue("press left " + selector + " " + held, state.getBoolean("hit")
                && Math.abs(state.getDouble("now") - state.getDouble("pressedTop")) <= 1);
        } finally {
            pointer(point, down, MotionEvent.ACTION_UP);
            checkpoint("native up " + tapSnapshot(screen));
        }
        // WebView can deliver click after ACTION_UP has returned. Keep both diagnostics.
        awaitPage(screen, "lateMajor.clicked===true && lateMajor.settled===true");
        checkpoint("after release " + tapSnapshot(screen));
    }

    private void exerciseLateMajorTap(ActivityScenario<MainActivity> screen) throws Exception {
        delayHistory(screen, false);
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const q=document.querySelector('[data-rec-search]');q.value='武汉大学';"
            + "q.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        click(screen, ".rec-expand[data-group=\"213\"]");
        click(screen, ".md-tab[data-group=\"107\"]");
        awaitPage(screen, "document.querySelectorAll('.md-card').length===4");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const q=document.querySelector('.md-find input');q.value='法学';"
            + "q.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        awaitPage(screen, "lateMajor.held[2025] && document.querySelectorAll('.md-card').length===1"
            + " && document.querySelector('.md-card strong')?.innerText==='法学'"
            + " && document.querySelector('.md-year[data-year=\"2024\"]')?.innerText.includes('1958名')"
            + " && !document.querySelector('.md-year[data-year=\"2025\"]')"
            + " && document.querySelector('.md-add')?.getAttribute('aria-pressed')==='false'");
        pressThroughHistory(screen, ".md-add", "document.querySelector('.md-year[data-year=\"2025\"]')"
                + "?.innerText.includes('2614名') && document.querySelector('.md-history')"
                + "?.innerText.includes('无确切记录显示')",
            "WHU 107 law: 2024 rank 1958 then 2025 rank 2614 during a native touch");
        awaitPage(screen, "lateMajor.clicked && document.querySelectorAll('.md-add[aria-pressed=true]').length===1"
            + " && lateMajor.button.getAttribute('aria-pressed')==='true'"
            + " && lateMajor.button.closest('.md-card').querySelector('strong').innerText==='法学'"
            + " && !document.querySelector('.md-save').disabled");
        checkpoint("WHU 107 law: native down and up retained the intended major after delayed history");
        back();
        click(screen, ".md-confirm .md-reset");
        awaitPage(screen, "!document.querySelector('dialog.md-picker[open]') && !document.querySelector('.ad-entry')");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{lateMajor.restore();delete window.lateMajor;const q=document.querySelector('[data-rec-search]');"
            + "q.value='';q.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        awaitPage(screen, "!window.lateMajor && document.querySelector('[data-rec-search]')?.value===''");
    }

    private void back() {
        InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
    }

    // Keep the last completed action in the host log even if the emulator disconnects.
    private void checkpoint(String action) {
        android.os.Bundle data = new android.os.Bundle();
        data.putString("gaojiuCheckpoint", action);
        InstrumentationRegistry.getInstrumentation().sendStatus(2, data);
    }

    // Isolate native navigation/export from the network using a synthetic, already
    // registered SDK session. The real authentication flow runs against local GoTrue.
    private void restoreFixtureAccount(ActivityScenario<MainActivity> screen) throws Exception {
        awaitPage(screen, "window.GaojiuAccount");
        VerifiedFixture fixture = new VerifiedFixture();
        screen.onActivity(activity -> {
            fixture.useTestIssuer(activity.getBridge());
            activity.getBridge().getWebView().evaluateJavascript(
                "localStorage.setItem('gaojiu-account-v1'," + org.json.JSONObject.quote(fixture.session)
                + "); location.replace('./index.html?deviceFixture=1')", null);
        });
        awaitPage(screen, "location.search === '?deviceFixture=1' && document.querySelector('#portalApp')");
    }

    @Test public void signedOutOfflineVisitorCannotOpenBusinessRoutes() throws Exception {
        try (ActivityScenario<MainActivity> screen = ActivityScenario.launch(MainActivity.class)) {
            awaitPage(screen, "window.GaojiuAccount");
            screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                "localStorage.removeItem('gaojiu-account-v1'); location.replace('./graduate.html')", null));
            awaitPage(screen, "location.pathname.endsWith('graduate.html') && document.querySelector('#gate-login button:enabled')"
                + " && document.querySelector('.gate-register') && !document.querySelector('#v3-results') && !window.Deadlines");
        }
    }

    @Test public void coldLaunchAndNavigateWithNetworkDisabled() throws Exception {
        try (ActivityScenario<MainActivity> screen = ActivityScenario.launch(MainActivity.class)) {
            restoreFixtureAccount(screen);
            // This account has no cached cloud preferences. Offline browsing is
            // available while writing a default identity awaits synchronization.
            awaitPage(screen, "document.querySelector('#accountEntry')?.textContent === '我的账号'"
                + " && document.querySelector('#portalApp a[data-close-identity][href=\"#positions\"]')");
            checkpoint("home ready");
            click(screen, "a[href*=journey]");
            awaitPage(screen, "Array.from(document.querySelectorAll('select')).some(s => s.options.length === 80 && Array.from(s.options).some(o => o.text === '电气自动化'))");
            checkpoint("journey ready");
            click(screen, "#accountEntry");
            awaitPage(screen, "document.querySelector('#accountDialog[open] [data-member]:not([hidden])')");
            // Exercise dialog dismissal independently of keyboard state.
            androidx.test.espresso.Espresso.closeSoftKeyboard();
            screen.onActivity(activity -> activity.getOnBackPressedDispatcher().onBackPressed());
            awaitPage(screen, "location.pathname.endsWith('journey.html') && !document.querySelector('dialog[open]')");
            checkpoint("account dialog dismissed");
            click(screen, "a[href*=graduate]");
            awaitPage(screen, "document.querySelector('h1')?.textContent.includes('毕业选岗') && "
                + "Array.from(document.querySelectorAll('#v3-career option')).filter(o => o.value).length === 80");
            checkpoint("graduate ready");
            back();
            awaitPage(screen, "location.pathname.endsWith('journey.html') && document.querySelector('select')");
            checkpoint("returned to journey");

            click(screen, "a[href*=graduate]");
            awaitPage(screen, "document.querySelector('#v3-career option[value=datacenter-operations]')");
            screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                "(() => {const career = document.querySelector('#v3-career'); career.value = 'datacenter-operations';"
                    + "career.dispatchEvent(new Event('change', {bubbles:true}));})()", null));
            click(screen, "a[href*=positions][href*=datacenter-operations]");
            checkpoint("filtered jobs link tapped");
            awaitPage(screen, "document.querySelector('#careerFilter')?.value === 'datacenter-operations'");
            checkpoint("filtered jobs ready");
        }
    }
    private void openPlans(ActivityScenario<MainActivity> screen, String province, String school, String keyword) {
        String route = "admissions/data?year=2026&type=plan&province=" + android.net.Uri.encode(province)
            + "&school=" + android.net.Uri.encode(school) + "&q=" + android.net.Uri.encode(keyword);
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "location.hash=" + org.json.JSONObject.quote(route), null));
    }

    private void exerciseExamGrade(ActivityScenario<MainActivity> screen) throws Exception {
        // A fixed school term, independent of the emulator date. No saved profile is injected.
        String field = "document.querySelector('#ad-profile-form [name=year]')";
        awaitPage(screen, "document.querySelector('dialog.exam-dialog[open]')");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "window.beforeGradeClock=Date.now; Date.now=()=>Date.parse('2026-12-28T08:00:00Z');"
            + "GaojiuAdmissions.render()", null));
        awaitPage(screen, field + "?.value==='2027' && Array.from(" + field + ".options,o=>o.label+'='+o.value).join('|')"
            + "==='高三2027年高考=2027|高二2028年高考=2028|高一2029年高考=2029|往届2026年高考=2026'");
        awaitPage(screen, "(()=>{const e=" + field + ",r=e.getBoundingClientRect();"
            + "return e===document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)})()");
        checkpoint("grade selector ready, DOM contains the four complete cohort labels");
        click(screen, "#ad-profile-form select[name=year]");
        // The native select window can appear a frame later than the WebView tap.
        androidx.test.espresso.Espresso.onView(androidx.test.espresso.matcher.ViewMatchers.withText("高一2029年高考"))
            .inRoot(androidx.test.espresso.matcher.RootMatchers.isDialog())
            .perform(androidx.test.espresso.action.ViewActions.click());
        awaitPage(screen, field + ".value==='2029' && document.querySelector('.exam-batch').innerText.includes('2029 年')");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const f=document.querySelector('#ad-profile-form');"
            + "f.elements.province.value='湖南'; f.elements.province.dispatchEvent(new Event('input',{bubbles:true}));"
            + "for(const s of f.elements.subjects)if(['物理','化学','生物'].includes(s.value))s.click();"
            + "f.elements.score.value='600'; f.elements.score.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        awaitPage(screen, "document.querySelectorAll('#ad-profile-form [name=subjects]:checked').length===3");
        String referenceRank = "document.querySelector('#ad-profile-form [name=rank]')?.value==='18876' && "
            + "/2026 年.*18384.*18876/.test(document.querySelector('.exam-range')?.innerText)";
        awaitPage(screen, referenceRank);
        String examActions = "(()=>{const d=document.querySelector('dialog.exam-dialog[open]');"
            + "if(!d||d.scrollTop!==0)return false;"
            + "const clip=d.getBoundingClientRect();"
            + "const buttons=['[data-exam-close]','.ei-save','.ei-custom','.exam-start'];"
            + "return buttons.every(selector=>{"
            + "const n=d.querySelector(selector);if(!n||n.disabled||n.hidden)return false;"
            + "const r=n.getBoundingClientRect();"
            + "return r.width>=36&&r.height>=36&&r.left>=Math.max(0,clip.left)"
            + "&&r.right<=Math.min(innerWidth,clip.right)&&r.top>=Math.max(0,clip.top)"
            + "&&r.bottom<=Math.min(innerHeight,clip.bottom)"
            + "&&[5,r.height/2,r.height-5].every(y=>n.contains(document.elementFromPoint(r.x+r.width/2,r.y+y)));"
            + "});})()";
        awaitPage(screen, examActions);
        touch(centerOf(screen, "#ad-profile-form .ei-save", false));
        awaitPage(screen, "!document.querySelector('dialog.exam-dialog[open]') && GaojiuAdmissions.getProfile().year==='2029'"
            + " && document.querySelector('.ad-profile')?.innerText.includes('2029 年高考')");
        awaitPage(screen, "document.querySelector('.ad-profile')?.innerText.includes('2026 年参考位次 18876 名')"
            + " && document.querySelector('.ad-recommend .rec-score')?.innerText.includes('2026 年参考同分位次 18384–18876')"
            + " && !document.querySelector('.rec-card') && GaojiuAdmissions.getProfile().rank===''");
        checkpoint("exam actions: all four targets in view, native save without scrolling");
        checkpoint("2029 plan preview: shared 2026 reference interval 18384-18876, stored rank still empty");
        click(screen, ".ad-profile a");
        awaitPage(screen, field + "?.selectedOptions[0]?.label==='高一2029年高考' && " + field + ".value==='2029'");
        awaitPage(screen, referenceRank + " && GaojiuAdmissions.getProfile().rank===''");
        checkpoint("estimated rank: 2029 cohort uses Hunan 2026 physics 600 -> 18876 before and after save");
        checkpoint("native grade picker: selected, saved and reopened grade 1, exam year 2029");
        // A real tap on a filled estimate must let the user replace it without first clearing.
        String rank = "document.querySelector('#ad-profile-form [name=rank]')";
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "window.nativeRanks=[];" + rank + ".addEventListener('input',e=>nativeRanks.push([e.isTrusted,e.target.value]))", null));
        click(screen, "#ad-profile-form [name=rank]");
        awaitPage(screen, rank + "===document.activeElement && nativeRanks.length===0");
        InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(android.view.KeyEvent.KEYCODE_4);
        InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(android.view.KeyEvent.KEYCODE_5);
        awaitPage(screen, "nativeRanks.length>=2");
        CompletableFuture<String> values = new CompletableFuture<>();
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "nativeRanks", values::complete));
        org.junit.Assert.assertEquals("[[true,\"4\"],[true,\"45\"]]", values.get(5, TimeUnit.SECONDS));
        awaitPage(screen, rank + ".value==='45' && " + rank + ".dataset.manual==='yes'");
        androidx.test.espresso.Espresso.closeSoftKeyboard();
        click(screen, "#ad-profile-form .ei-save");
        awaitPage(screen, "!document.querySelector('dialog.exam-dialog[open]') && GaojiuAdmissions.getProfile().rank==='45'"
            + " && GaojiuAdmissions.getProfile().manualRank===true");
        click(screen, ".ad-profile a");
        awaitPage(screen, rank + "?.value==='45' && " + rank + ".dataset.manual==='yes'"
            + " && /2026 年.*18384.*18876/.test(document.querySelector('.exam-range')?.innerText)");
        checkpoint("manual rank: real tap and native typing replaced 18876 with 45 through save and reopen");
        awaitPage(screen, examActions);
        touch(centerOf(screen, "#ad-profile-form .exam-start", false));
        awaitPage(screen, "location.hash==='#admissions/plans' && document.querySelector('#ad-create-plan')"
            + " && !document.querySelector('dialog.exam-dialog[open]') && GaojiuAdmissions.getProfile().rank==='45'"
            + " && GaojiuAdmissions.getProfile().manualRank===true");
        checkpoint("exam actions: native simulate after reopening manual rank, no automatic scrolling");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "Date.now=window.beforeGradeClock; delete window.beforeGradeClock", null));
    }

    private void exerciseFilters(ActivityScenario<MainActivity> screen) throws Exception {
        awaitPage(screen, "document.querySelector('.rec-range')?.innerText.includes('18384–18876')"
            + " && document.querySelector('.rec-policy summary')?.innerText.includes('仅供演练')"
            + " && !document.querySelector('.rec-policy').open");
        click(screen, ".rec-policy summary");
        awaitPage(screen, "document.querySelector('.rec-policy[open]')?.innerText.includes('不代表不招生')");
        click(screen, ".rec-policy summary");
        awaitPage(screen, "!document.querySelector('.rec-policy').open");
        checkpoint("visible same-score range and touch disclosure with source limits");
        final String school = ".rf-main button[aria-label=\"院校\"]";
        final String wuhan = ".rf-panel[open] input[aria-label=\"武汉市\"]";
        final String panel = "document.querySelector('dialog.rf-panel[open]')";
        click(screen, school);
        click(screen, wuhan);
        awaitPage(screen, panel + "?.querySelector('.rf-n')?.textContent==='已选 1'");
        back();
        awaitPage(screen, "!" + panel + " && !document.querySelector('.rf-remove') && location.hash==='#admissions/plans'");
        click(screen, school);
        click(screen, wuhan);
        click(screen, ".rf-panel[open] [role=tab]:last-child");
        click(screen, ".rf-panel[open] input[aria-label=\"985\"]");
        awaitPage(screen, panel + "?.querySelector('.rf-n')?.textContent==='已选 2'");
        click(screen, ".rf-panel[open] .rf-primary");
        awaitPage(screen, "!" + panel + " && document.querySelectorAll('.rf-remove').length===2");
        // Native touches for buttons, DOM input/change for text and the platform drop-down.
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const q=document.querySelector('[data-rec-search]');q.value='4201 213';q.dispatchEvent(new Event('input',{bubbles:true}));"
            + "const m=document.querySelector('[aria-label=\"推荐模式\"]');m.value='专业';m.dispatchEvent(new Event('change',{bubbles:true}))})()", null));
        awaitPage(screen, "document.querySelectorAll('.rec-card').length===1"
            + " && document.querySelector('.rec-card')?.innerText.includes('药学(中外合作办学)')"
            + " && document.querySelector('.rec-card')?.innerText.includes('专业待核')"
            + " && document.querySelector('[data-rec-search]')?.value==='4201 213'"
            + " && document.querySelector('[aria-label=\"搜索范围\"]')?.value==='院校'");
        click(screen, ".rf-search .rf-primary");
        awaitPage(screen, "document.activeElement===document.querySelector('.rec-total')"
            + " && ['.rec-total','.rec-card h3'].every(selector=>{"
            + "const e=document.querySelector(selector);if(!e)return false;"
            + "const r=e.getBoundingClientRect();return r.height>8 && [r.top+3,r.bottom-3].every(y=>"
            + "e.contains(document.elementFromPoint(r.left+r.width/2,y)))})");
        checkpoint("explicit search focuses visible count and first result, clear of navigation");
        awaitPage(screen, "document.querySelector('.rec-card .rec-metrics [title=\"首选物理，再选化学\"] strong')?.innerText==='化'");
        click(screen, ".rec-card .rf-add");
        awaitPage(screen, "document.querySelector('dialog.md-picker[open] .md-add')?.innerText==='专业1'"
            + " && !document.querySelector('.md-save').disabled && document.querySelectorAll('.ad-entry').length===0");
        back();
        click(screen, "dialog.md-confirm[open] .md-reset");
        awaitPage(screen, "!document.querySelector('dialog[open]') && document.querySelectorAll('.ad-entry').length===0");
        click(screen, ".rf-main .rf-clear");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const m=document.querySelector('[aria-label=\"推荐模式\"]');m.value='院校';m.dispatchEvent(new Event('change',{bubbles:true}))})()", null));
        awaitPage(screen, "!document.querySelector('.rf-remove') && document.querySelector('.rec-expand')"
            + " && document.querySelector('[data-rec-search]')?.value===''");
        checkpoint("filters: Back cancels, Wuhan + 985, school 4201 group 213 in major mode, preselect and discard before saving");
    }

    private void exerciseLongTitle(ActivityScenario<MainActivity> screen) throws Exception {
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const q=document.querySelector('[data-rec-search]');q.value='1108 104';"
            + "q.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        awaitPage(screen, "document.querySelectorAll('.rec-expand[data-group=\"104\"]').length===1"
            + " && document.querySelector('.rec-card')?.innerText.includes('北京理工大学')");
        click(screen, ".rec-expand[data-group=\"104\"]");
        awaitPage(screen, "document.querySelectorAll('.md-card').length===9"
            + " && document.querySelectorAll('.md-year[data-year=\"2024\"]').length===8"
            + " && document.querySelector('.md-history')?.innerText.includes('无确切记录显示')");
        String name = "工科试验班（智能制造与智能车辆菁英班）";
        String button = "[...document.querySelectorAll('.md-name')].find(b=>b.innerText.trim()==='" + name + "')";
        awaitPage(screen, button);
        float[] arrow = centerOfElement(screen, button + ".querySelector('svg')", true);
        // A WebView can redirect a tap to a nearby button even when a badge covers the arrow.
        awaitPage(screen, "(()=>{const b=" + button + ",r=b.querySelector('svg').getBoundingClientRect();"
            + "return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))"
            + " && [...document.querySelectorAll('.md-card')].every(card=>{"
            + "const badge=card.querySelector('.md-band').getBoundingClientRect();"
            + "return [...card.querySelectorAll('.md-name,.md-tag')].every(el=>{"
            + "const a=el.getBoundingClientRect();return a.width>0 && a.height>0 && badge.width>0 && badge.height>0"
            + " && (a.right<=badge.left||a.left>=badge.right||a.bottom<=badge.top||a.top>=badge.bottom)})})})()");
        touch(arrow);
        awaitPage(screen, "document.querySelector('dialog.rec-popup[open][aria-label=\"专业详情\"] h4')?.innerText==='" + name + "'");
        click(screen, "dialog.rec-popup[open] header button");
        awaitPage(screen, "!document.querySelector('dialog.rec-popup[open]') && document.querySelector('.md-save').disabled"
            + " && !document.querySelector('.md-add[aria-pressed=\"true\"]')");
        click(screen, ".md-close");
        awaitPage(screen, "!document.querySelector('dialog.md-picker[open]')");
        checkpoint("BIT 104: nine clear major titles and native arrow tap opened the intended major without selecting it");
    }

    private void openFromScoreNotes(ActivityScenario<MainActivity> screen, String card) throws Exception {
        // Record all three spots once. Re-querying their centres between taps can conceal a layout shift.
        String arm = "(()=>{const c=" + card + ",g=c?.querySelector('.rec-year[data-year=\"2026\"][data-level=group]');"
            + "const a=[...g.querySelectorAll('.rec-score-help'),c.querySelector('.rec-expand')];"
            + "if(a.length!==3||a[0].textContent!=='最低分'||a[1].textContent!=='等效分')return;"
            + "a[1].scrollIntoView({block:'center',behavior:'instant'});"
            + "const shown=s=>s.display!=='none'&&s.visibility==='visible'&&Number(s.opacity)===1;"
            + "const visible=(e,b)=>shown(getComputedStyle(e))&&b.width>=46&&b.height>=23.9"
            + "&&b.top>=0&&b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight"
            + "&&e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));"
            + "const icon=e=>{const s=getComputedStyle(e,'::after');return shown(s)&&s.content==='\"?\"'"
            + "&&parseFloat(s.width)>=10&&parseFloat(s.height)>=10&&e.scrollWidth<=e.clientWidth+1};"
            + "const events=[],hits=a.map((e,i)=>{const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;"
            + "for(const k of ['pointerdown','click'])e.addEventListener(k,v=>events.push([i,k,v.isTrusted,k==='click'||v.pointerType==='touch']),{once:true});"
            + "return ()=>{const p=e.getBoundingClientRect();return Math.abs(p.left+p.width/2-x)<1&&Math.abs(p.top+p.height/2-y)<1"
            + "&&visible(e,p)&&(i===2||icon(e))}});"
            + "window.whuNotes={a,events,ready:()=>hits.every(hit=>hit()),count:n=>events.length===2*n"
            + "&&events.every(([i,k,t,f],j)=>i===Math.floor(j/2)&&k===(j%2?'click':'pointerdown')&&t&&f),"
            + "read:i=>{const t=document.querySelector('[role=tooltip]');return t&&document.querySelectorAll('[role=tooltip]').length===1"
            + "&&visible(t,t.getBoundingClientRect())&&t.id&&t.id===a[i].getAttribute('aria-describedby')&&a[i].getAttribute('aria-expanded')==='true'"
            + "&&a[1-i].getAttribute('aria-expanded')==='false'?t.innerText.replace(/\\s/g,''):''}}})()";
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(arm, null));
        awaitPage(screen, "window.whuNotes?.ready() && whuNotes.count(0)");
        float[] minimum = centerOfElement(screen, "whuNotes.a[0]", false);
        float[] equivalent = centerOfElement(screen, "whuNotes.a[1]", false);
        float[] picker = centerOfElement(screen, "whuNotes.a[2]", false);
        touch(minimum);
        awaitPage(screen, "whuNotes.count(1) && whuNotes.ready()"
            + " && /2026年专业组投档最低分.*606分.*16047名.*18876名.*靠前2829名/.test(whuNotes.read(0))");
        touch(equivalent);
        awaitPage(screen, "whuNotes.count(2) && whuNotes.ready()"
            + " && /2026年专业组投档等效分.*2026年湖南物理类.*16047名.*606分.*600分高6分/.test(whuNotes.read(1))");
        touch(picker);
        awaitPage(screen, "whuNotes.count(3) && !document.querySelector('[role=tooltip]')"
            + " && !document.querySelector('.md-add[aria-pressed=true]')"
            + " && document.querySelector('dialog.md-picker[open] .md-card')?.innerText.includes('药学(中外合作办学)')"
            + " && document.querySelector('dialog.md-picker[open] .md-card')?.innerText.includes('078')");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript("delete window.whuNotes", null));
        checkpoint("score notes: trusted WHU 213 minimum, equivalent and original picker taps opened unselected 078");
    }

    private void exerciseMajorDialog(ActivityScenario<MainActivity> screen) throws Exception {
        // Isolated account and local data. Drive the actual release WebView with touch and Back.
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "GaojiuChoices.setItem('gaojiu:admissions-profile:1',JSON.stringify({province:'湖南',year:'2026',"
            + "examType:'普通类',batch:'本科批',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876'}));"
            + "GaojiuAdmissions.render()", null));
        awaitPage(screen, "document.querySelector('[data-rec-search]')");
        exerciseDelayedSource(screen);
        exerciseLateMajorTap(screen);
        exerciseFilters(screen);
        exerciseLongTitle(screen);
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const q=document.querySelector('[data-rec-search]');q.value='武汉大学';q.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        String open = ".rec-expand[data-group=\"213\"]";
        String modal = "document.querySelector('dialog.md-picker[open]')";
        String metricsCard = "document.querySelector('.rec-expand[data-group=\"213\"]')?.closest('.rec-card')";
        awaitPage(screen, metricsCard + "?.querySelector('.score-year[data-level=group]')?.innerText.replace(/\\s/g,'')"
            + "==='26年招生2人最低分606分最低位次16047名比我位次靠前2829名等效分606分等效分差高6分'");
        checkpoint("WHU 213 group: 606, 16047, ahead 2829, 606, above 6");
        openFromScoreNotes(screen, metricsCard);
        awaitPage(screen, modal + "?.innerText.includes('药学(中外合作办学)') && " + modal
            + ".innerText.includes('078') && document.querySelector('.md-save').disabled");
        awaitPage(screen, modal + "?.querySelector('.score-year[data-level=major]')?.innerText.replace(/\\s/g,'')"
            + "==='26年招生2人最低分—最低位次—比我位次—等效分—等效分差—'");
        click(screen, ".md-add");
        awaitPage(screen, "document.querySelector('.md-add').innerText==='专业1'");
        back();
        awaitPage(screen, "document.querySelector('.md-confirm[open]')?.innerText.includes('是否保存')");
        click(screen, ".md-confirm .md-reset");
        awaitPage(screen, "!" + modal + " && !document.querySelector('.ad-entry')");
        checkpoint("cancelled unsaved WHU 213 via Android Back");
        click(screen, open);
        click(screen, ".md-tab[data-group=\"107\"]");
        awaitPage(screen, "document.querySelectorAll('.md-add').length===4 && " + modal
            + ".innerText.includes('2614') && " + modal + ".scrollWidth<=" + modal + ".clientWidth");
        awaitPage(screen, "(()=>{const law=[...document.querySelectorAll('.md-card')].find(c=>c.querySelector('.md-name')?.innerText.includes('法学'));"
            + "if(!law)return false;const rows=[...law.querySelectorAll('.md-year')].map(r=>r.innerText.replace(/\\s/g,''));"
            + "return rows.length===3&&rows[0]==='26年招生2人最低分—最低位次—比我位次—等效分—等效分差—'"
            + "&&rows[1]==='25年招生5人最低分647分最低位次2614名比我位次靠前16262名等效分653分等效分差高53分'"
            + "&&rows[2]==='24年招生5人最低分653分最低位次1958名比我位次靠前16918名等效分658分等效分差高58分'})()");
        checkpoint("WHU majors: 213 pharmacy no cutoff, 107 law actual 647/2614 and 653/1958 to 653 and 658");
        click(screen, ".md-add");
        String picked = "document.querySelectorAll('.md-add[aria-pressed=true]').length===1"
                + " && document.querySelector('.md-save')?.disabled===false";
        awaitPage(screen, picked);
        click(screen, ".md-reset");
        awaitPage(screen, "document.querySelector('.md-save').disabled && !document.querySelector('.md-add[aria-pressed=true]')");
        click(screen, ".md-tab[data-group=\"213\"]");
        awaitPage(screen, "document.querySelector('.md-tab[data-group=\"213\"][aria-selected=true]')"
                + " && document.querySelectorAll('.md-add').length===1 && document.querySelector('.md-save').disabled");
        click(screen, ".md-add");
        // Native ACTION_UP can return before WebView emits the preceding click.
        // Arm the two-tap probe only after the exact new selection is reflected.
        awaitPage(screen, picked + " && document.querySelector('.md-add[aria-pressed=true]')"
                + "?.closest('.md-card')?.innerText.includes('药学(中外合作办学)')");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "window.repeatTap=[];window.press=undefined;window.addEventListener('pointerdown',function down(e){"
            + "window.press=[Math.round(e.timeStamp),Math.round(performance.now()),e.pointerType,e.isTrusted];"
            + "if(window.repeatTap.length)window.removeEventListener('pointerdown',down,true);},true);"
            + "window.addEventListener('click',function tap(e){"
            + "const a=e.target.closest('a'); const label=e.target.closest('.md-save')?'save':"
            + "a?.pathname.endsWith('/graduate.html')?'graduate':e.target.tagName;"
            + "const result={label,down:window.press,trusted:e.isTrusted,event:Math.round(e.timeStamp),"
            + "now:Math.round(performance.now()),detail:e.detail,x:e.clientX,y:e.clientY};"
            + "window.repeatTap.push(result);"
            + "const record=()=>sessionStorage.setItem('tapTrace',JSON.stringify(window.repeatTap));record();"
            + "if(window.repeatTap.length===2)window.removeEventListener('click',tap,true);"
            + "requestAnimationFrame(()=>{result.prevented=e.defaultPrevented;"
            + "result.frame=Math.round(performance.now());record();});},true)",null));
        awaitPage(screen, "window.repeatTap?.length===0 && window.press===undefined");
        float[] savePoint = centerOf(screen, ".md-save");
        touch(savePoint);
        // Reuse the original coordinates after the dialog closes. A locator
        // lookup for the second tap would miss click-through to bottom nav.
        awaitPage(screen, "document.querySelector('.rec-saved')");
        touch(savePoint);
        // Allow the probe to read the trace on a navigation failure too. The assertions
        // below still require the exact two targets, interception and original page.
        awaitPage(screen, "location.pathname.endsWith('/graduate.html') || "
            + "(window.repeatTap?.length===2 && window.repeatTap[1].prevented!==undefined)");
        CompletableFuture<String> taps = new CompletableFuture<>();
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "JSON.parse(sessionStorage.getItem('tapTrace'))", taps::complete));
        String trace = taps.get(5, TimeUnit.SECONDS);
        checkpoint("same coordinates: " + trace);
        JSONArray events = new JSONArray(trace);
        if (events.length() != 2 || !"save".equals(events.getJSONObject(0).getString("label")))
            throw new AssertionError("unexpected first press: " + trace);
        org.json.JSONObject repeated = events.getJSONObject(1);
        if (!"graduate".equals(repeated.getString("label")))
            throw new AssertionError("did not hit bottom navigation: " + trace);
        if (!repeated.getBoolean("prevented")) throw new AssertionError("second tap not intercepted: " + trace);
        awaitPage(screen, "location.hash==='#admissions/plans' && document.querySelectorAll('.ad-entry').length===1 && !" + modal + " && document.querySelector('.ad-entry')?.innerText.includes('药学(中外合作办学)')"
            + " && document.querySelector('.ad-entry [name=groupCode]').value==='213'");
        click(screen, open);
        awaitPage(screen, "document.querySelector('.md-add')?.innerText==='专业1' && document.querySelector('.md-save').disabled");
        back();
        awaitPage(screen, "!" + modal + " && document.querySelectorAll('.ad-entry').length===1");
        checkpoint("saved, reopened and verified WHU group, major direction and Back");
        awaitPage(screen, "document.querySelector('.rec-expand[data-group=\"213\"]')?.innerText==='志愿1·已选1'"
            + " && document.querySelector('.vs-nav button:nth-child(3)')?.textContent==='志愿表(1)'");
        click(screen, ".vs-nav button:nth-child(3)");
        String group = ".vs-main .vs-row[data-index=\"1\"]";
        awaitPage(screen, "document.querySelectorAll('.vs-main .vs-row').length===45"
            + " && document.querySelectorAll('.vs-reserve .vs-row').length===10"
            + " && document.querySelector('.vs-main .vs-row')?.innerText.includes('武汉大学中外合作 [213组]')");
        // The first visit must be tappable without centerOf scrolling over a collision.
        String count = group + " .vs-expand";
        awaitPage(screen, "(()=>{const e=document.querySelector('" + count + "'),r=e.getBoundingClientRect();"
                + "return [r.top+2,r.top+r.height/2,r.bottom-2].every(y=>e.contains(document.elementFromPoint(r.left+r.width/2,y)))})()");
        touch(centerOf(screen, count, false));
        awaitPage(screen, "document.querySelectorAll('.vs-major').length===6"
            + " && document.querySelector('.vs-major')?.innerText.includes('078')"
            + " && document.querySelector('.vs-major')?.innerText.includes('80000')");
        checkpoint("first group expanded by native touch without scrolling");
        click(screen, ".vs-major .vs-outline");
        awaitPage(screen, "document.querySelector('.md-add')?.innerText==='专业1' && !document.querySelector('.md-reset').disabled");
        click(screen, ".md-reset");
        awaitPage(screen, "document.querySelector('.md-add')?.innerText==='加入志愿表' && !document.querySelector('.md-save').disabled");
        click(screen, ".md-add");
        click(screen, ".md-save");
        awaitPage(screen, "!" + modal + " && document.querySelector('.vs-expand')?.getAttribute('aria-expanded')==='true'"
            + " && document.querySelector('.vs-feedback')?.innerText.includes('已保存')");
        click(screen, ".vs-switcher label:nth-child(2) input");
        awaitPage(screen, "document.querySelector('.vs-history')?.innerText.includes('606')");
        click(screen, ".vs-switcher label:nth-child(3) input");
        awaitPage(screen, "document.querySelectorAll('.vs-main th').length===13"
            + " && document.querySelectorAll('.vs-main tbody tr').length===6"
            + " && document.querySelector('.vs-main tbody')?.innerText.includes('078')");
        verifySheetExport(screen);
        click(screen, ".vs-nav button:first-child");
        awaitPage(screen, "document.querySelector('[data-rec-search]')?.value==='武汉大学'"
            + " && document.querySelector('.rec-expand[data-group=\"213\"]')?.innerText==='志愿1·已选1'");
        checkpoint("verified grouped sheet, six slots, edit and save, details, grid and return");
        exerciseSavedReceipt(screen);
    }

    private void exerciseSavedReceipt(ActivityScenario<MainActivity> screen) throws Exception {
        click(screen, ".rf-main .rf-clear");
        delayHistory(screen, true);
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const m=document.querySelector('[aria-label=\"推荐模式\"]');m.value='专业';"
            + "m.dispatchEvent(new Event('change',{bubbles:true}));"
            + "const f=document.querySelector('[data-rec-search]');f.value='法学';"
            + "f.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        String law = ".rec-card[data-plan=\"whu-whu-plan-18-2026-da39a3-15\"]";
        awaitPage(screen, "document.querySelector('[aria-label=\"搜索范围\"]')?.value==='专业'"
            + " && document.querySelector('.rec-results > button')?.innerText==='显示更多'");
        awaitPage(screen, "lateMajor.held[2024] && lateMajor.held[2025] && document.querySelector('.rec-fetch')"
            + " && document.querySelectorAll('.rec-results > .rec-card').length===6 && !document.querySelector('" + law + "')");
        pressThroughHistory(screen, ".rec-results > button", "!document.querySelector('.rec-fetch')"
            + " && document.querySelectorAll('.rec-results > .rec-card').length===6",
            "show more: 2024 and 2025 records delivered between native down and up");
        // Keyword search includes related majors. 湘南学院's new law plan is the final result.
        awaitPage(screen, "(()=>{const cards=Array.from(document.querySelectorAll('.rec-results > .rec-card'));"
            + "const ids=cards.map(e=>e.dataset.plan);"
            + "return ids.length===13 && ids.every(Boolean) && new Set(ids).size===13"
            + " && cards[8].matches('" + law + "') && cards[8].innerText.includes('武汉大学')"
            + " && ids[12]==='invschool-eab2e28847fa3bca-10' && cards[12].innerText.includes('湘南学院')})()");
        checkpoint("show more: real tap revealed WHU 107 law after delayed records");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "lateMajor.restore();delete window.lateMajor", null));
        awaitPage(screen, "!window.lateMajor && !document.querySelector('.rec-fetch')");
        awaitPage(screen, "(()=>{const card=document.querySelector('" + law + "'),"
            + "title=card?.querySelector('.rec-metrics [title]');"
            + "return title?.title==='首选物理，再选不限' && title.querySelector('strong')?.innerText==='不限'"
            + " && card.querySelector('.rec-major p')?.innerText==='首选物理，再选不限 · 计划 2 人'})()");
        click(screen, law + " .rf-add");
        awaitPage(screen, "document.querySelector('dialog.md-picker[open] .md-add[aria-pressed=true]')"
            + "?.closest('.md-card')?.innerText.includes('法学')");
        awaitPage(screen, "(()=>{const item=document.querySelector('dialog.md-picker[open] .md-meta [title]');"
            + "return item?.title==='首选物理，再选不限' && item.innerText==='选科要求 不限'})()");
        checkpoint("subjects: WHU 213 chemistry and 107 law unrestricted after physics, list and picker");
        closePickerSourceAfterReading(screen,
            "dialog.md-picker[open] .md-card:has(.md-add[aria-pressed=\"true\"]) details", false);
        click(screen, ".md-save");
        awaitPage(screen, "(()=>{const card=document.querySelector('" + law + "');"
            + "return card?.querySelector('.rec-saved button')?.innerText==='查看志愿表'"
            + " && card.innerText.includes('2614') && card.innerText.includes('1958') && !card.querySelector('.rec-fetch')})()");
        // A locator that scrolls before pressing would hide a collision with the bottom navigation.
        awaitPage(screen, "(()=>{const e=document.querySelector('.rec-saved button'),r=e.getBoundingClientRect();"
            + "return [r.top+2,r.top+r.height/2,r.bottom-2].every(y=>e.contains(document.elementFromPoint(r.left+r.width/2,y)))})()");
        touch(centerOf(screen, ".rec-saved button", false));
        // This same sheet was last viewed in grid mode during the export test. Check it
        // before switching back to compact rows. Do not accept a missing group in either view.
        awaitPage(screen, "location.hash==='#admissions/plans?view=sheet' && "
            + "document.querySelector('.vs-switcher input:checked')?.value==='表格模式'");
        awaitPage(screen, "(()=>{const groups=document.querySelectorAll('.vs-main tbody');"
            + "if(groups.length!==2)return false;"
            + "const check=(g,n,name,code,major)=>{const c=g.rows[0].cells;"
            + "return g.rows.length===6 && c[0].textContent===n && c[1].textContent==='4201'"
            + " && c[2].textContent===name && c[4].textContent===code && c[5].textContent===major};"
            + "return check(groups[0],'01','武汉大学中外合作 [213组]','078','药学(中外合作办学)')"
            + " && check(groups[1],'02','武汉大学 [107组]','034','法学')})()");
        checkpoint("after direct touch, grid retained both groups and exact majors 213/078 and 107/034");
        awaitPage(screen, "(()=>{const grid=document.querySelector('.vs-main table'),area=grid.parentElement;"
            + "const price=(row,value)=>{const td=row.cells[9],text=td.firstChild,r=new Range();"
            + "if(!text?.data?.startsWith(value))return false;"
            + "r.setStart(text,0);r.setEnd(text,value.length);const lines=r.getClientRects(),box=td.getBoundingClientRect();"
            + "return lines.length===1 && lines[0].width>0 && lines[0].left>=box.left && lines[0].right<=box.right};"
            + "const drug=grid.tBodies[0].rows[0],law=grid.tBodies[1].rows[0];"
            + "return price(drug,'80000') && price(law,'5850') && drug.cells[9].innerText.endsWith('当年相关专业收费）')"
            + " && law.cells[11].innerText.includes('2025 · 法学') && law.cells[12].innerText.includes('2024 · 法学')"
            + " && law.cells[11].innerText.includes('647 / 2614') && law.cells[12].innerText.includes('653 / 1958')"
            + " && area.scrollWidth>area.clientWidth && document.documentElement.scrollWidth<=innerWidth+1})()");
        checkpoint("grid prices 80000 and 5850 occupy one line inside their cells");
        click(screen, ".vs-switcher label:first-child input");
        awaitPage(screen, "document.querySelector('.vs-switcher input:checked')?.value==='精简模式'");
        awaitPage(screen, "location.hash==='#admissions/plans?view=sheet' && "
            + "document.querySelector('.vs-main .vs-row[data-index=\"2\"]')?.innerText.includes('武汉大学 [107组]')");
        checkpoint("law 107: receipt top, center, bottom directly hittable after both prior years; touch opened second group");
        exerciseRemovals(screen);
    }

    private void exerciseDelayedSource(ActivityScenario<MainActivity> screen) throws Exception {
        delayHistory(screen, true);
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{const q=document.querySelector('[data-rec-search]');q.value='武汉大学';"
            + "q.dispatchEvent(new Event('input',{bubbles:true}))})()", null));
        click(screen, ".rec-expand[data-group=\"213\"]");
        click(screen, ".md-tab[data-group=\"107\"]");
        awaitPage(screen, "lateMajor.held[2024] && lateMajor.held[2025] && document.querySelectorAll('.md-card').length===4"
            + " && document.querySelector('.md-history')?.innerText.includes('查询历年专业记录中')"
            + " && !document.querySelector('.md-year:not([data-year=\"2026\"])')");
        closePickerSourceAfterReading(screen, "dialog.md-picker[open] .md-card:last-child details", true);
        awaitPage(screen, "document.querySelector('.md-save').disabled && !document.querySelector('.md-add[aria-pressed=true]')");
        checkpoint("picker: same native tap position closed WHU 107 law after both withheld years arrived");
        back();
        awaitPage(screen, "!document.querySelector('dialog.md-picker[open]') && !document.querySelector('.ad-entry')");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "lateMajor.restore();delete window.lateMajor", null));
        awaitPage(screen, "!window.lateMajor");
    }

    private void closePickerSourceAfterReading(ActivityScenario<MainActivity> screen, String details,
                                               boolean delayed) throws Exception {
        String summary = details + " summary";
        String raw = details + " .rec-subject-original";
        String element = "document.querySelector('" + summary + "')";
        String complete = "document.querySelector('dialog.md-picker[open] .md-history > span[aria-live]')"
                + "?.innerText.includes('无确切记录显示') && " + element
                + "?.closest('.md-card').querySelector('.md-year[data-year=\"2025\"]')?.innerText.includes('2614名')"
                + " && " + element + "?.closest('.md-card').querySelector('.md-year[data-year=\"2024\"]')?.innerText.includes('1958名')";
        awaitPage(screen, element + "?.closest('.md-card').querySelector('strong')?.innerText==='法学'");
        if (!delayed) awaitPage(screen, complete);
        click(screen, summary);
        awaitPage(screen, "(()=>{const s=" + element + ",d=s.parentElement,t=d.querySelector('.rec-subject-original');"
                + "if(!d.open || t?.innerText.trim()!=='选科原文 物理')return false;"
                + "const r=t.getBoundingClientRect();return t.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()");
        touch(centerOf(screen, raw, false));
        awaitPage(screen, element + "!==document.activeElement && " + element + ".parentElement.open");
        // The single-major card may reach the top scroll limit before the summary reaches the bottom.
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                "(()=>{const s=" + element + ",p=s.closest('.md-body');"
                + "p.scrollBy({top:s.getBoundingClientRect().bottom-p.getBoundingClientRect().bottom+6,behavior:'instant'});"
                + "s.addEventListener('click',e=>{if(e.isTrusted)s.dataset.returnClick='yes'},{once:true})})()", null));
        awaitPage(screen, "(()=>{const s=" + element + ",p=s.closest('.md-body'),r=s.getBoundingClientRect(),"
                + "a=s.parentElement.querySelector('a[href]'),b=a.getClientRects()[0];"
                + "return s!==document.activeElement && s.parentElement.open"
                + " && (Math.abs(r.bottom-p.getBoundingClientRect().bottom+6)<1 || p.scrollTop===0)"
                + " && s.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))"
                + " && !a.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))})()");
        float[] original = centerOf(screen, summary, false);
        if (delayed) {
            screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript("lateMajor.release()", null));
            awaitPage(screen, complete);
            float[] arrived = centerOf(screen, summary, false);
            assertTrue("delayed source shifted from " + original[1] + " to " + arrived[1],
                Math.abs(arrived[0]-original[0])<=1 && Math.abs(arrived[1]-original[1])<=1);
        }
        touch(original);
        awaitPage(screen, element + ".dataset.returnClick==='yes' && !" + element + ".parentElement.open");
        if (!delayed) checkpoint("picker: first native tap closed WHU 107 law source after reading text and scrolling back");
    }

    private void exerciseSourceAtBottom(ActivityScenario<MainActivity> screen, String group) throws Exception {
        String summary = group + " .vs-major details summary";
        String element = "document.querySelector('" + summary + "')";
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "window.scrollBy({top:" + element + ".getBoundingClientRect().bottom-innerHeight+65,behavior:'instant'})", null));
        awaitPage(screen, "(()=>{const s=" + element + ",r=s.getBoundingClientRect();"
                + "return !s.parentElement.open && Math.abs(r.bottom-innerHeight+65)<1"
                + " && s.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()");
        // A native tap, without an implicit scroll to the centre before or after opening.
        touch(centerOf(screen, summary, false));
        awaitPage(screen, "(()=>{const s=" + element + ",d=s.parentElement;"
                + "if(!d.open)return false;"
                + "return [s,...d.querySelectorAll('p')].slice(0,3).map(e=>e.innerText.trim()).join('|')"
                + "==='查看计划与来源|首选物理，再选不限|选科原文 物理'"
                + " && [s,...d.querySelectorAll('p')].slice(0,3).every(e=>{const range=document.createRange();"
                + "range.selectNodeContents(e);const rects=[...range.getClientRects()];"
                + "return rects.length>0 && rects.every(r=>r.width>0 && [r.left+1,r.left+r.width/2,r.right-1]"
                + ".every(x=>e.contains(document.elementFromPoint(x,r.top+r.height/2))))})})()");
        touch(centerOf(screen, summary, false));
        awaitPage(screen, "!" + element + ".parentElement.open");
        checkpoint("source: native bottom tap exposed WHU 107 law requirement and raw plan above navigation, then closed");
    }

    private void exerciseRemovals(ActivityScenario<MainActivity> screen) throws Exception {
        String first = ".vs-main .vs-row[data-index=\"1\"]";
        String second = ".vs-main .vs-row[data-index=\"2\"]";
        String expand = second + " .vs-expand";
        String modal = ".vs-dialog[open]";
        String remove = second + " [aria-label=\"删除专业1\"]";
        String law = "document.querySelector('" + second + " .vs-major')?.innerText.includes('法学')";
        awaitPage(screen, "document.querySelector('" + expand + "')?.getAttribute('aria-expanded')==='false'");
        click(screen, expand);
        awaitPage(screen, law);
        exerciseSourceAtBottom(screen, second);
        click(screen, remove);
        awaitPage(screen, "document.querySelector('" + modal + "')?.innerText.includes('删除志愿2的法学')");
        click(screen, modal + " footer button:first-child");
        awaitPage(screen, "!document.querySelector('" + modal + "') && " + law);
        click(screen, remove);
        awaitPage(screen, "document.querySelector('" + modal + "')?.innerText.includes('删除志愿2的法学')");
        click(screen, modal + " .vs-ok");
        String single = "document.querySelectorAll('.vs-sheet .vs-expand').length===1"
                + " && document.querySelector('" + first + "')?.innerText.includes('213组')"
                + " && document.querySelector('" + second + "')?.classList.contains('vs-empty')";
        awaitPage(screen, single);
        reloadSheet(screen, single);
        String deleteGroup = first + " [aria-label=\"删除志愿1\"]";
        String description = "document.querySelector('" + modal + "')?.innerText.includes('武汉大学中外合作 [213组]')";
        click(screen, deleteGroup);
        awaitPage(screen, description);
        click(screen, modal + " footer button:first-child");
        awaitPage(screen, "!document.querySelector('" + modal + "') && " + single);
        click(screen, deleteGroup);
        awaitPage(screen, description);
        click(screen, modal + " .vs-ok");
        String empty = "document.querySelectorAll('.vs-main .vs-empty').length===45 && !document.querySelector('.vs-expand')";
        awaitPage(screen, empty);
        reloadSheet(screen, empty);
        checkpoint("native cancel and delete major 107, retain 213, cancel and delete group 213, verified both reloads");
    }

    private void reloadSheet(ActivityScenario<MainActivity> screen, String predicate) throws Exception {
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                "window.beforeSheetReload=true; location.reload()", null));
        awaitPage(screen, "!window.beforeSheetReload && location.hash==='#admissions/plans?view=sheet'"
                + " && performance.getEntriesByType('navigation')[0]?.type==='reload' && " + predicate);
    }

    // Intercept only the system chooser. The plugin, bridge and FileProvider
    // write are real. Cancellation must never be presented as a saved CSV.
    private void verifySheetExport(ActivityScenario<MainActivity> screen) throws Exception {
        String export = ".vs-actions .vs-outline";
        String feedback = "document.querySelector('.vs-feedback')?.innerText";
        Intents.init();
        try {
            Intents.intending(hasAction(Intent.ACTION_CREATE_DOCUMENT)).respondWith(
                new android.app.Instrumentation.ActivityResult(android.app.Activity.RESULT_CANCELED, null));
            click(screen, export);
            awaitPage(screen, feedback + ".includes('已取消保存')");
            Intents.intended(hasAction(Intent.ACTION_CREATE_DOCUMENT));
        } finally {
            Intents.release();
        }
        android.content.Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        java.io.File file = java.io.File.createTempFile("gaojiu-choices", ".csv", context.getCacheDir());
        Intents.init();
        try {
            Intent selection = new Intent().setData(androidx.core.content.FileProvider.getUriForFile(context,
                context.getPackageName() + ".fileprovider", file));
            Intents.intending(hasAction(Intent.ACTION_CREATE_DOCUMENT)).respondWith(
                new android.app.Instrumentation.ActivityResult(android.app.Activity.RESULT_OK, selection));
            click(screen, export);
            awaitPage(screen, feedback + ".includes('志愿草表已保存')");
            Intents.intended(hasAction(Intent.ACTION_CREATE_DOCUMENT));
            String csv = new String(java.nio.file.Files.readAllBytes(file.toPath()), java.nio.charset.StandardCharsets.UTF_8);
            assertTrue("Saved CSV must include the verified choice and its position",
                csv.contains("药学(中外合作办学)") && csv.contains("213") && csv.contains("志愿1"));
            checkpoint("verified CSV cancellation, native save and contents of WHU 213");
        } finally {
            Intents.release();
            file.delete();
        }
    }

    @Test public void offlinePlansShowSourceSeatsCampusAndSeparateDirections() throws Exception {
        try (ActivityScenario<MainActivity> screen = ActivityScenario.launch(MainActivity.class)) {
            restoreFixtureAccount(screen);
            screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                "location.hash='admissions/plans'", null));
            awaitPage(screen, "document.querySelector('.ad-simulation')?.innerText.includes('模拟志愿填报')"
                + " && GaojiuSimulation.subjectError('湖南','新高考选科',['物理','历史']).includes('首选')");
            screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                "GaojiuAdmissionsFacts.recommendationData('湖南','2026').then(d=>{"
                + "const result=GaojiuSimulation.recommend({province:'湖南',year:'2026',track:'新高考选科',"
                + "subjects:['物理','化学','生物'],score:'600'},d.records);"
                + "const groups=GaojiuSimulation.schoolGroups(result.items).filter(g=>g[0].plan.schoolName==='武汉大学' && g[0].plan.groupCode==='107');"
                + "window.offlineRecommendation=groups.length===1 && groups[0].length===4 && groups[0][0].lineRank===4630 && result.range.join('-')==='18384-18876' && result.items.some(i=>"
                + "i.plan.schoolName==='武汉大学' && i.plan.majorName==='大数据管理与应用' && i.line?.minScore===642 && i.band==='高风险')})", null));
            awaitPage(screen, "window.offlineRecommendation===true");
            exerciseExamGrade(screen);
            exerciseMajorDialog(screen);
            openPlans(screen, "河北", "河南大学", "人工智能");
            awaitPage(screen, "(() => { const rows=document.querySelectorAll('.ad-facts-results tbody tr');"
                + "if(rows.length!==1)return false; const r=rows[0];"
                + "return r.cells[1].textContent.includes('河南大学') && r.textContent.includes('人工智能')"
                + " && r.textContent.includes('郑州龙子湖校区') && r.textContent.includes('物理+化学')"
                + " && r.querySelector('.ad-facts-metrics strong')?.textContent.trim()==='3 人'"
                + " && r.querySelector('[data-ad-review]')?.textContent.includes('音乐学')"
                + " && Array.from(r.querySelectorAll('a')).some(a=>a.hostname==='zs.henu.edu.cn'); })()");
            openPlans(screen, "江西", "河南大学", "软件工程");
            awaitPage(screen, "(() => { const rows=Array.from(document.querySelectorAll('.ad-facts-results tbody tr'));"
                + "return rows.length===4 && rows.every(r=>r.cells[1].textContent.includes('河南大学'))"
                + " && ['工程智能软件','数智空间','科学与工程可视化'].every(t=>rows.some(r=>r.textContent.includes(t))); })()");
            openPlans(screen, "湖南", "北京师范大学(珠海校区)", "历史学");
            awaitPage(screen, "(() => { const rows=Array.from(document.querySelectorAll('.ad-facts-results tbody tr'));"
                + "return rows.length>0 && rows.every(r=>r.cells[1].textContent.includes('北京师范大学(珠海校区)'))"
                + " && rows.some(r=>r.textContent.includes('历史学') && r.textContent.includes('珠海校区')); })()");
        }
    }

    @Test public void exportsV4CalendarToChosenDocument() throws Exception {
        android.content.Context context = androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().getTargetContext();
        java.io.File file = java.io.File.createTempFile("gaojiu-calendar", ".ics", context.getCacheDir());
        java.util.concurrent.CountDownLatch written = new java.util.concurrent.CountDownLatch(1);
        android.os.FileObserver observer = new android.os.FileObserver(file.getAbsolutePath(), android.os.FileObserver.CLOSE_WRITE) {
            @Override public void onEvent(int event, String path) { written.countDown(); }
        };
        observer.startWatching();
        Intents.init();
        try (ActivityScenario<MainActivity> screen = ActivityScenario.launch(MainActivity.class)) {
            restoreFixtureAccount(screen);
            Intent selection = new Intent().setData(androidx.core.content.FileProvider.getUriForFile(context,
                context.getPackageName() + ".fileprovider", file));
            Intents.intending(hasAction(Intent.ACTION_CREATE_DOCUMENT)).respondWith(
                new android.app.Instrumentation.ActivityResult(android.app.Activity.RESULT_OK, selection));
            // Deadline helpers are loaded only when the visitor opens the job board.
            awaitPage(screen, "document.querySelector('#accountEntry')?.textContent === '我的账号' && !window.Deadlines");
            click(screen, "#portalApp a[data-close-identity][href=\"#positions\"]");
            awaitPage(screen, "document.querySelector('#careerLanding input[type=search]')?.getClientRects().length && !window.Deadlines");
            click(screen, "#careerLanding a[href=\"#positions?find=1\"]");
            awaitPage(screen, "window.Deadlines && document.querySelector('#accountDialog a')");
            screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                "Deadlines.download({deadlineAt:'2026-12-03 17:00',title:'测试岗位'}, Date.parse('2026-12-02T08:00:00+08:00'))", null));
            assertTrue("Calendar saved", written.await(30, TimeUnit.SECONDS));
            Intents.intended(hasAction(Intent.ACTION_CREATE_DOCUMENT));
            byte[] bytes = new byte[(int) file.length()];
            try (java.io.DataInputStream in = new java.io.DataInputStream(new java.io.FileInputStream(file))) {
                in.readFully(bytes);
            }
            String calendar = new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
            assertTrue(calendar, calendar.startsWith("BEGIN:VCALENDAR"));
            assertTrue(calendar, calendar.contains("测试岗位"));
            assertTrue(calendar, calendar.contains("END:VCALENDAR"));
        } finally {
            Intents.release();
            observer.stopWatching();
            file.delete();
        }
    }

    // QA branch only. The asset and helpers below are packaged in the test APK.
    private String retentionEval(ActivityScenario<MainActivity> screen, String expression) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        screen.onActivity(a -> a.getBridge().getWebView().evaluateJavascript(expression, result::complete));
        String value = result.get(10, TimeUnit.SECONDS);
        assertTrue("WebView probe produced no value", value != null && !value.equals("null"));
        if (value.startsWith("{")) {
            org.json.JSONObject obj = new org.json.JSONObject(value);
            if (obj.has("error")) throw new AssertionError(obj.getString("error"));
        }
        return value;
    }

    // All measurements below run on the same UI frame. CSS positions are WebView-local;
    // Android's native chooser may legitimately open outside that WebView, on the same display.
    private int[] retentionDevice(MainActivity activity) {
        android.graphics.Rect screen = activity.getWindowManager().getCurrentWindowMetrics().getBounds();
        WebView web = activity.getBridge().getWebView();
        int[] p = new int[2];
        web.getLocationOnScreen(p);
        return new int[]{screen.left, screen.top, screen.right, screen.bottom,
                         p[0], p[1], p[0]+web.getWidth(), p[1]+web.getHeight()};
    }

    private org.json.JSONObject retentionSelect(ActivityScenario<MainActivity> screen, String choice) throws Exception {
        org.json.JSONObject out = new org.json.JSONObject();
        java.util.concurrent.atomic.AtomicReference<String> last = new java.util.concurrent.atomic.AtomicReference<>("not-shown");
        java.util.concurrent.atomic.AtomicReference<MainActivity> owner = new java.util.concurrent.atomic.AtomicReference<>();
        screen.onActivity(owner::set);
        CompletableFuture<org.json.JSONObject[]> settled = new CompletableFuture<>();
        try {
            out.put("before", new org.json.JSONObject(retentionEval(screen, "__retain439.choiceSample(true)")));
            touch(centerOf(screen, ".md-adjust select", false));
            androidx.test.espresso.Espresso.onView(androidx.test.espresso.matcher.ViewMatchers.withText(choice))
                .inRoot(org.hamcrest.CoreMatchers.anyOf(androidx.test.espresso.matcher.RootMatchers.isDialog(),
                            androidx.test.espresso.matcher.RootMatchers.isPlatformPopup()))
                .check((item, missing) -> {
                    if (missing != null) throw missing;
                    item.postOnAnimation(new Runnable() {
                        int count;
                        final org.json.JSONObject[] frames = new org.json.JSONObject[3];
                        public void run() {
                            if (settled.isDone()) return;
                            try {
                                MainActivity activity = owner.get();
                                WebView web = activity.getBridge().getWebView();
                                android.view.View host = activity.getWindow().getDecorView(), window = item.getRootView();
                                android.view.WindowManager.LayoutParams app = activity.getWindow().getAttributes();
                                android.view.ViewGroup.LayoutParams params = window.getLayoutParams();
                                if (!(params instanceof android.view.WindowManager.LayoutParams)) {
                                    throw new AssertionError("native root has no WindowManager.LayoutParams");
                                }
                                android.view.WindowManager.LayoutParams panel = (android.view.WindowManager.LayoutParams)params;
                                int[] device = retentionDevice(activity), p = new int[2], q = new int[2];
                                item.getLocationOnScreen(p);
                                window.getLocationOnScreen(q);
                                int[] box = {p[0], p[1], p[0]+item.getWidth(), p[1]+item.getHeight(),
                                             q[0], q[1], q[0]+window.getWidth(), q[1]+window.getHeight()};
                                android.graphics.Rect clip = new android.graphics.Rect();
                                boolean hostFocus = host.hasWindowFocus(), webFocus = web.hasWindowFocus();
                                boolean layerFocus = window.hasWindowFocus(), itemFocus = item.hasWindowFocus();
                                boolean attached = window!=host && item.isAttachedToWindow() && window.isAttachedToWindow()
                                    && web.isAttachedToWindow() && host.isAttachedToWindow() && web.getRootView()==host
                                    && item.getWindowToken()==window.getWindowToken()
                                    && window.getWindowToken()!=null && window.getWindowToken()!=host.getWindowToken();
                                boolean visible = host.isShown() && window.isShown() && item.isShown() && web.isShown()
                                    && item.getLocalVisibleRect(clip) && clip.width()==item.getWidth()
                                    && clip.height()==item.getHeight() && item.getWidth()>0 && item.getHeight()>0;
                                boolean enabled = item.isEnabled() && web.isEnabled() && window.isEnabled();
                                int word = 0;
                                if (item instanceof android.widget.TextView) {
                                    CharSequence value = ((android.widget.TextView)item).getText();
                                    word = "服从".contentEquals(value)?1:"不服从".contentEquals(value)?2:0;
                                }
                                int noFocus = android.view.WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
                                int noTouch = android.view.WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
                                boolean panelType = panel.type==android.view.WindowManager.LayoutParams.TYPE_APPLICATION_PANEL
                                    || panel.type==android.view.WindowManager.LayoutParams.TYPE_APPLICATION_SUB_PANEL;
                                boolean dialogType = panel.type==android.view.WindowManager.LayoutParams.TYPE_APPLICATION
                                    || panel.type==android.view.WindowManager.LayoutParams.TYPE_APPLICATION_ATTACHED_DIALOG;
                                boolean appType = app.type==android.view.WindowManager.LayoutParams.TYPE_BASE_APPLICATION
                                    || app.type==android.view.WindowManager.LayoutParams.TYPE_APPLICATION;
                                // A non-focusable application popup leaves the underlying Activity focused.
                                // A focusable dialog or panel must own focus itself.
                                boolean legalFocus = (panel.flags & noFocus)!=0
                                    ? panelType && hostFocus && webFocus && !layerFocus && !itemFocus
                                    : (dialogType || panelType) && layerFocus && itemFocus && !hostFocus && !webFocus;
                                boolean canTouch = (panel.flags & noTouch)==0 && (app.flags & (noFocus|noTouch))==0;
                                boolean inScreen = box[0]>=box[4] && box[1]>=box[5] && box[2]<=box[6] && box[3]<=box[7]
                                    && box[4]>=device[0] && box[5]>=device[1] && box[6]<=device[2] && box[7]<=device[3]
                                    && device[4]>=device[0] && device[5]>=device[1] && device[6]<=device[2] && device[7]<=device[3];
                                org.json.JSONObject sample = new org.json.JSONObject().put("device",new JSONArray(device))
                                    .put("box",new JSONArray(box)).put("host",new JSONArray().put(app.type).put(app.flags).put(hostFocus))
                                    .put("layer",new JSONArray().put(panel.type).put(panel.flags).put(layerFocus))
                                    .put("itemFocus",itemFocus).put("webFocus",webFocus).put("attached",attached)
                                    .put("visible",visible).put("enabled",enabled).put("word",word);
                                boolean ready = appType && legalFocus && canTouch && attached && visible && enabled && inScreen
                                    && word==("服从".equals(choice)?1:2);
                                last.set(sample.toString());
                                if (!ready || (count>0 && !frames[count-1].toString().equals(last.get()))) count=0;
                                if (ready) frames[count++]=sample;
                                if (count==3) settled.complete(frames);
                                else item.postOnAnimation(this);
                            } catch (Exception | AssertionError error) {
                                settled.completeExceptionally(error);
                            }
                        }
                    });
                });
            org.json.JSONObject[] positions = settled.get(5, TimeUnit.SECONDS);
            JSONArray frames = new JSONArray();
            for (org.json.JSONObject p : positions) frames.put(p);
            JSONArray r = positions[2].getJSONArray("box");
            float[] tap = {(r.getInt(0)+r.getInt(2))/2f, (r.getInt(1)+r.getInt(3))/2f};
            out.put("frames",frames).put("tap",new JSONArray(tap));
            touch(tap);
            awaitPage(screen, "document.querySelector('.md-adjust select')?.value===" + org.json.JSONObject.quote(choice));
            out.put("after", new org.json.JSONObject(retentionEval(screen, "__retain439.choiceSample(false)")));
            return out;
        } catch (Exception | AssertionError ex) {
            settled.cancel(false);
            out.put("after", new org.json.JSONObject(retentionEval(screen, "__retain439.choiceSample(false)")));
            throw new AssertionError("native choice failed " + last.get() + " " + out, ex);
        }
    }

    private String retentionOwner(ActivityScenario<MainActivity> screen) throws Exception {
        // Verify the same fixture at both public account boundaries. Only its digest is reported.
        String encoded = retentionEval(screen, "(()=>{const id=GaojiuChoices.status().owner;"
            + "return id && id===GaojiuAccount.user()?.id?id:null})()");
        String owner = new JSONArray("[" + encoded + "]").getString(0);
        assertTrue("wrong fixture owner", "00000000-0000-4000-8000-000000000001".equals(owner));
        byte[] bytes = java.security.MessageDigest.getInstance("SHA-256")
            .digest(owner.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        StringBuilder digest = new StringBuilder();
        for (byte b:bytes) digest.append(String.format(java.util.Locale.ROOT,"%02x",b & 255));
        return digest.toString();
    }

    private void retentionSnapshot(ActivityScenario<MainActivity> screen, String prefix,
                                   String stage, org.json.JSONObject chooser) throws Exception {
        String owner = retentionOwner(screen);
        retentionEval(screen, "__retain439.capture('" + stage + "')");
        awaitPage(screen, "__retain439.ready()");
        org.json.JSONObject snapshot = new org.json.JSONObject(retentionEval(screen, "__retain439.take()"));
        assertTrue("owner changed during read", owner.equals(retentionOwner(screen)));
        snapshot.put("owner",owner);
        if (chooser != null) snapshot.put("chooser", chooser);
        checkpoint(prefix + stage + " " + snapshot);
    }

    @Test public void retainsSavedChoice() throws Exception {
        android.os.Bundle args = InstrumentationRegistry.getArguments();
        String phase = args.getString("phase"), nonce = args.getString("challenge");
        assertTrue("invalid phase", "old".equals(phase) || "new".equals(phase));
        assertTrue("invalid challenge", nonce != null && nonce.matches("[0-9a-f]{32}"));
        String prefix = "retain439 " + phase + " " + nonce + " ";
        boolean previous = "old".equals(phase);
        android.content.Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        android.content.pm.PackageInfo pkg = app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
        assertTrue("unexpected release package", pkg.packageName.equals("com.gaojiu.career")
            && pkg.getLongVersionCode()==(previous?40:41) && pkg.versionName.equals(previous?"4.1.38":"4.1.39"));
        try (ActivityScenario<MainActivity> screen = ActivityScenario.launch(MainActivity.class)) {
            // Each process obtains a fresh offline session for the same synthetic owner.
            // Only the OLD phase may prepare a profile or save a choice.
            restoreFixtureAccount(screen);
            awaitPage(screen, "document.querySelector('#accountEntry')?.textContent==='我的账号' && window.GaojiuChoices"
                + " && GaojiuChoices.status().owner==='00000000-0000-4000-8000-000000000001'");
            checkpoint(prefix + "app " + new org.json.JSONObject().put("name",pkg.packageName)
                .put("version",pkg.versionName).put("code",pkg.getLongVersionCode())
                .put("installed",pkg.firstInstallTime).put("updated",pkg.lastUpdateTime)
                .put("uid",app.getApplicationInfo().uid));
            try (java.util.Scanner input = new java.util.Scanner(
                    InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("retain439.js"), "UTF-8")) {
                assertTrue(retentionEval(screen, input.useDelimiter("\\A").next()).equals("true"));
            }
            retentionEval(screen, "__retain439.init('" + phase + "')");
            org.json.JSONObject chooser = null;
            if (previous) {
                retentionEval(screen, "__retain439.seed()");
                awaitPage(screen, "document.querySelector('[data-rec-search]')");
                retentionEval(screen, "__retain439.search()");
                click(screen, "[data-band=\"全部\"]");
                String open = ".rec-expand[data-group=\"213\"]";
                awaitPage(screen, "document.querySelector('" + open + "')?.closest('.rec-card')"
                    + "?.querySelector('.score-year[data-level=group]')?.innerText.includes('16047')");
                retentionEval(screen, "__retain439.group()");
                click(screen, open);
                awaitPage(screen, "document.querySelector('dialog.md-picker[open] .md-add')");
                retentionEval(screen, "__retain439.picker()");
                click(screen, ".md-add");
                awaitPage(screen, "document.querySelector('.md-add')?.innerText==='专业1'");
                chooser = retentionSelect(screen, "服从");
                retentionEval(screen, "__retain439.draft()");
                click(screen, ".md-save");
                awaitPage(screen, "document.querySelector('.rec-saved button')?.innerText==='查看志愿表'");
            }
            // The candidate's first observation precedes any navigation to the admissions pages.
            retentionSnapshot(screen, prefix, "start", chooser);
            if (!previous) retentionEval(screen, "__retain439.reopen()");
            String nav = ".vs-nav button:nth-child(3)";
            awaitPage(screen, "document.querySelector('" + nav + "')?.textContent==='志愿表(1)'");
            retentionEval(screen, "__retain439.tab()");
            touch(centerOf(screen, nav, false));
            String count = ".vs-main .vs-row[data-index=\"1\"] .vs-expand";
            awaitPage(screen, "document.querySelector('" + count + "')");
            int[] device = new int[8];
            screen.onActivity(a -> {
                WebView web = a.getBridge().getWebView();
                android.graphics.Rect rect = new android.graphics.Rect();
                assertTrue("WebView clipped or unfocused", web.isShown() && web.hasWindowFocus()
                    && web.getGlobalVisibleRect(rect) && rect.width()==web.getWidth() && rect.height()==web.getHeight());
                System.arraycopy(retentionDevice(a),0,device,0,8);
            });
            checkpoint(prefix + "first " + new org.json.JSONObject(retentionEval(screen, "__retain439.first()"))
                    .put("device",new JSONArray(device)));
            touch(centerOf(screen, count, false));
            awaitPage(screen, "document.querySelectorAll('.vs-main .vs-major').length===6");
            retentionEval(screen, "__retain439.opened()");
            click(screen, ".vs-switcher label:nth-child(2) input");
            awaitPage(screen, "document.querySelector('.vs-school .vs-year')?.innerText.includes('16047')");
            checkpoint(prefix + "details " + retentionEval(screen, "__retain439.details()"));
            click(screen, ".vs-switcher label:nth-child(3) input");
            awaitPage(screen, "document.querySelector('.vs-main tbody tr')?.cells[12]?.innerText.replace(/\\s/g,'').includes('—/—')");
            checkpoint(prefix + "grid " + retentionEval(screen, "__retain439.grid()"));
            retentionSnapshot(screen, prefix, "end", null);
        }
    }
}
