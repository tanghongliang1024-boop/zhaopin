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
public class NativeSheetProbeTest {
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

    private String readState(ActivityScenario<MainActivity> screen, String expr) throws Exception {
        CompletableFuture<String> state = new CompletableFuture<>();
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(expr, state::complete));
        return state.get(8, TimeUnit.SECONDS);
    }

    @Test public void tapSourceOnLoadedSheet() throws Exception {
        try (ActivityScenario<MainActivity> screen = ActivityScenario.launch(MainActivity.class)) {
            restoreFixtureAccount(screen);
            awaitPage(screen, "location.search==='?deviceFixture=1'&&window.GaojiuChoices&&document.querySelector('#accountEntry')?.textContent==='我的账号'");
            checkpoint("sheet670 seeded user ready");
            readState(screen, "(()=>{const c=GaojiuChoices,profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'}; const major={id:'e1',order:0,schoolId:'scut',majorId:'',groupCode:'115',planId:'scut-hn-26-047',planMajor:'计算机类（含计算机科学与技术、信息安全）',note:'',adjustment:'不服从',sheetPosition:1}; const book={id:'a',name:'单独模拟测试',year:'2026',province:'湖南',entries:{e1:major},createdAt:'fixed',updatedAt:'fixed'}; c.setItem('gaojiu:admissions-profile:1',JSON.stringify(profile));c.setItem('gaojiu:admissions-plans:1',JSON.stringify({activeId:'a',plans:{a:book}})); location.hash='admissions/plans?view=sheet'})()");
            awaitPage(screen, "location.hash==='#admissions/plans?view=sheet'&&window.GaojiuAdmissions&&document.querySelector('.vs-sheet')");
            checkpoint("sheet670 loaded plans route");
            awaitPage(screen, "document.querySelector('.vs-main .vs-expand')?.innerText.replace(/\\s/g,'')==='已填专业1'");
            click(screen, ".vs-switcher label:nth-child(2) input");
            awaitPage(screen, "document.querySelector('.vs-switcher input:checked')?.value==='详细模式'&&document.querySelector('.vs-main .vs-expand')");
            if (!"true".equals(readState(screen, "document.querySelector('.vs-main .vs-expand').getAttribute('aria-expanded')==='true'"))) {
                click(screen, ".vs-main .vs-expand");
            }
            awaitPage(screen, "(()=>{const card=document.querySelector('.vs-main .vs-major-info'),row=y=>[...card.querySelectorAll('.vs-year[data-year=\"'+y+'\"] span b')].slice(1).map(b=>b.textContent).join('/'); return card?.querySelector('h4')?.innerText==='计算机类（含计算机科学与技术、信息安全）'&&row(2024)==='645分/2862名/靠前16014名/651分/高51分'&&row(2025)==='639分/3975名/靠前14901名/645分/高45分'&&card.querySelector('summary')?.innerText.includes('查看计划与来源')})()");
            checkpoint("sheet670 SCUT 115 047 after 2024 645/2862/16014/651/+51 and 2025 639/3975/14901/645/+45");
            readState(screen, "(()=>{const node=document.querySelector('.vs-main .vs-major-info summary'),read=()=>GaojiuChoices.getItem('gaojiu:admissions-plans:1'),raw=read(),rect=()=>node.getBoundingClientRect(),mid=()=>{const r=rect();return [r.left+r.width/2,r.top+r.height/2]}; const a=window.anchor670={ready:false,events:[],raw}; const y=mid()[1]; window.scrollTo({left:0,top:Math.round(scrollY+y-200),behavior:'instant'}); requestAnimationFrame(()=>requestAnimationFrame(()=>{const [x,y]=mid();a.x=x;a.y=y; for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{const hit=node.contains(e.target);a.events.push([type,e.target.localName,hit,e.isTrusted,e.pointerType,Math.round(e.clientX),Math.round(e.clientY)]); if(type==='click'&&!hit){e.preventDefault();e.stopImmediatePropagation()}},true); a.state=()=>{const [ox,oy]=mid(),u=document.elementFromPoint(x,y);return {x,y,ox,oy,width:innerWidth,height:innerHeight,scale:devicePixelRatio,scroll:scrollY,under:u?.localName,hit:node.contains(u),same:raw===read()&&JSON.parse(raw).plans.a.entries.e1.planId==='scut-hn-26-047',open:node.parentElement.open,events:a.events,anchoring:CSS.supports('overflow-anchor','none'),index:getComputedStyle(document.querySelector('.vs-major-index')).overflowAnchor}}; a.ready=true}))})()");
            awaitPage(screen, "window.anchor670?.ready");
            checkpoint("sheet670 initial " + readState(screen, "anchor670.state()"));
            awaitPage(screen, "window.anchor670?.ready&&Math.abs(anchor670.y-200)<=1&&anchor670.state().hit&&!anchor670.state().open&&anchor670.state().same&&innerWidth===960");
            float[] xy = centerOf(screen, ".vs-main .vs-major-info summary", false);
            boolean valid = true;
            for (int n = 1; n <= 4; n++) {
                touch(xy);
                awaitPage(screen, "anchor670.events.some(e=>e[0]==='click')&&anchor670.events.filter(e=>e[0]==='click').length>=" + n);
                readState(screen, "anchor670.done=false;requestAnimationFrame(()=>requestAnimationFrame(()=>{anchor670.done=true}))");
                awaitPage(screen, "anchor670.done");
                String value = readState(screen, "anchor670.state()");
                checkpoint("sheet670 after " + n + " " + value);
                org.json.JSONObject s = new org.json.JSONObject(value);
                JSONArray events = s.getJSONArray("events");
                valid &= events.length() == 3*n && s.getBoolean("open") == (n%2 == 1)
                        && s.getBoolean("same") && s.getBoolean("hit")
                        && Math.abs(s.getDouble("ox")-s.getDouble("x"))<=1
                        && Math.abs(s.getDouble("oy")-s.getDouble("y"))<=1;
                for (int i=0; i<events.length(); i++) {
                    JSONArray e=events.getJSONArray(i);
                    valid &= new String[]{"pointerdown","pointerup","click"}[i%3].equals(e.getString(0))
                        && "summary".equals(e.getString(1)) && e.getBoolean(2) && e.getBoolean(3)
                        && (i%3==2 || "touch".equals(e.getString(4)))
                        && Math.abs(e.getInt(5)-s.getDouble("x"))<=1.5 && Math.abs(e.getInt(6)-s.getDouble("y"))<=1.5;
                }
                if (!valid && n>=2) break;
            }
            assertTrue("same native point must stay on summary and alternate twice without opening a link",valid);
            checkpoint("sheet670 four trusted native taps stayed on source");
        }
    }
}
