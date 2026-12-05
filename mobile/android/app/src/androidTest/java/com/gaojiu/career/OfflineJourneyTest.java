package com.gaojiu.career;

import static org.junit.Assert.assertEquals;

import android.os.SystemClock;
import android.content.Intent;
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
                        if ("true".equals(value)) result.complete(true);
                        else if (SystemClock.uptimeMillis() >= deadline) result.complete(false);
                        else web.postOnAnimation(this);
                    });
                }
            };
            probe.run();
        });
        assertEquals(expression, Boolean.TRUE, result.get(35, TimeUnit.SECONDS));
    }

    private void click(ActivityScenario<MainActivity> screen, String selector) throws Exception {
        awaitPage(screen, "document.querySelector('" + selector + "')");
        screen.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "document.querySelector('" + selector + "').click()", null));
    }

    private void back(ActivityScenario<MainActivity> screen) {
        screen.onActivity(activity -> activity.getOnBackPressedDispatcher().onBackPressed());
    }

    @Test public void coldLaunchAndNavigateWithNetworkDisabled() throws Exception {
        try (ActivityScenario<MainActivity> screen = ActivityScenario.launch(MainActivity.class)) {
            awaitPage(screen, "document.querySelector('#portalApp [data-choose-identity]')");
            click(screen, "a[href*=journey]");
            awaitPage(screen, "Array.from(document.querySelectorAll('select')).some(s => s.options.length === 80 && Array.from(s.options).some(o => o.text === '电气自动化'))");
            click(screen, "#accountEntry");
            awaitPage(screen, "document.querySelector('#accountDialog[open] a')?.textContent.includes('在浏览器注册')");
            back(screen);
            awaitPage(screen, "location.pathname.endsWith('journey.html') && !document.querySelector('dialog[open]')");
            click(screen, "a[href*=graduate]");
            awaitPage(screen, "document.querySelector('h1')?.textContent.includes('毕业选岗') && document.querySelector('select option')");
            back(screen);
            awaitPage(screen, "location.pathname.endsWith('journey.html') && document.querySelector('select')");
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
            Intent selection = new Intent().setData(androidx.core.content.FileProvider.getUriForFile(context,
                context.getPackageName() + ".fileprovider", file));
            Intents.intending(hasAction(Intent.ACTION_CREATE_DOCUMENT)).respondWith(
                new android.app.Instrumentation.ActivityResult(android.app.Activity.RESULT_OK, selection));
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
}
