package com.gaojiu.career;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(DocumentsPlugin.class);
        super.onCreate(state);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (getBridge() == null) { moveTaskToBack(true); return; }
                WebView web = getBridge().getWebView();
                // An open dialog can consume Back. The Activity owns history across documents.
                web.evaluateJavascript("document.dispatchEvent(new Event('gaojiu:back',{cancelable:true}))", unhandled -> {
                    if ("false".equals(unhandled) || isFinishing() || isDestroyed()) return;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
