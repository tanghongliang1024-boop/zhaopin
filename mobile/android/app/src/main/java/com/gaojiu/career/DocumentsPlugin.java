package com.gaojiu.career;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "GaojiuDocuments")
public class DocumentsPlugin extends Plugin {
    private final AtomicBoolean choosing = new AtomicBoolean(false);

    @PluginMethod
    public void save(PluginCall call) {
        String filename = call.getString("filename", "");
        String mime = call.getString("mime", "");
        String data = call.getString("data");
        boolean supported = (mime.equals("text/calendar") && filename.endsWith(".ics"))
            || (mime.equals("text/csv") && filename.endsWith(".csv"))
            || (mime.equals("application/json") && filename.endsWith(".json"));
        if (!supported || filename.contains("/") || filename.contains("\\") || data == null || data.length() > 5592408) {
            call.reject("导出文件格式或大小不受支持。");
            return;
        }
        if (!choosing.compareAndSet(false, true)) {
            call.reject("请先完成当前文件保存。");
            return;
        }
        Intent pick = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, filename);
        bridge.executeOnMainThread(() -> {
            try {
                startActivityForResult(call, pick, "documentSelected");
            } catch (RuntimeException error) {
                choosing.set(false);
                call.reject("无法打开系统文件选择器。", error);
            }
        });
    }

    // A process restart cancels the export. Private documents never enter saved instance state.
    @Override protected Bundle saveInstanceState() { return null; }

    private void complete(PluginCall call, boolean saved) {
        JSObject result = new JSObject();
        result.put("saved", saved);
        call.resolve(result);
    }

    @ActivityCallback
    private void documentSelected(PluginCall call, ActivityResult result) {
        choosing.set(false);
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_CANCELED) { complete(call, false); return; }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null || !"content".equals(uri.getScheme())) {
            call.reject("未取得保存位置。");
            return;
        }
        bridge.execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException("Missing output stream");
                out.write(Base64.decode(call.getString("data"), Base64.DEFAULT));
            } catch (IOException | RuntimeException error) {
                call.reject("无法写入文件，请重新选择保存位置。", error);
                return;
            }
            complete(call, true);
        });
    }
}
