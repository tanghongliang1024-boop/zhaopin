package com.gaojiu.career;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(DocumentsPlugin.class);
        super.onCreate(state);
    }
}
