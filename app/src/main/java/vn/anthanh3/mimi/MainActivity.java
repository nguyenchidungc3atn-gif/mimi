package vn.anthanh3.mimi;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.content.pm.ResolveInfo;
import android.speech.RecognitionService;
import java.util.List;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.net.Uri;
import android.content.ContentValues;
import android.provider.MediaStore;
import android.os.Environment;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.io.ByteArrayInputStream;
import android.util.Base64;
import java.util.Locale;

/** Mimi: mở index.html trong WebView, dùng nhận giọng nói và giọng đọc của Android. */
public class MainActivity extends Activity {
    private static final int REQ_MIC = 7;
    private static final int REQ_CAM = 9;
    private static final int REQ_NOTI = 10;
    static volatile boolean visible = false;
    private PermissionRequest camReq;
    private WebView printView;
    private static final int REQ_FILE = 8;
    private ValueCallback<Uri[]> fileCb;
    private WebView web;
    private SpeechRecognizer sr;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private boolean session = false; // đang có một lượt nghe
    private static final int REQ_SR = 11;
    private final Handler h = new Handler(Looper.getMainLooper());
    private ComponentName srComp = null;   // dịch vụ nhận giọng đang dùng
    private String srName = "";            // tên hiển thị để chẩn đoán
    private String lastLang = "vi-VN";
    private int retries = 0;               // số lần tạo lại bộ nghe trong một lượt
    private int lastCode = 0;              // mã lỗi Android gần nhất
    private boolean dialogMode = false;    // dùng hộp thoại nghe của Google thay cho nghe ngầm
    private boolean dialogOpen = false;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(() -> {
                    boolean cam = false;
                    for (String r : req.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) cam = true;
                    if (cam && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                        if (camReq != null) camReq.deny();
                        camReq = req;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM);
                        return;
                    }
                    req.grant(req.getResources());
                });
            }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try { startActivityForResult(Intent.createChooser(i, "Chọn file"), REQ_FILE); }
                catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "MimiAndroid");

        tts = new TextToSpeech(this, status -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            if (ttsReady) {
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { ttsEv("start", id); }
                    @Override public void onDone(String id) { ttsEv("end", id); }
                    @Override @Deprecated public void onError(String id) { ttsEv("error", id); }
                    @Override public void onError(String id, int code) { ttsEv("error", id); }
                });
            }
        });

        dialogMode = getSharedPreferences("mimi_sr", MODE_PRIVATE).getBoolean("dialog", false);
        pickService();
        web.loadUrl("file:///android_asset/index.html");
        if (!hasMic()) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
    }

    private boolean hasMic() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_SR) {
            dialogOpen = false;
            if (!session) return;
            ArrayList<String> r = (res == RESULT_OK && data != null) ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            if (r != null && !r.isEmpty() && r.get(0) != null && !r.get(0).isEmpty()) srEv("result", r.get(0));
            else srEv("error", "no-speech");
            endSession();
            return;
        }
        if (req == REQ_FILE && fileCb != null) {
            Uri[] r = null;
            if (res == RESULT_OK && data != null && data.getData() != null) r = new Uri[]{data.getData()};
            fileCb.onReceiveValue(r);
            fileCb = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_MIC && hasMic() && web != null) web.reload();
        if (code == REQ_CAM && camReq != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) camReq.grant(camReq.getResources()); else camReq.deny();
            camReq = null;
        }
    }

    private void js(final String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }
    private void srEv(String type, String data) {
        js("window.__mimiNative&&window.__mimiNative('" + type + "'," + JSONObject.quote(data == null ? "" : data) + ")");
    }
    private void ttsEv(String type, String id) {
        js("window.__mimiTTS&&window.__mimiTTS('" + type + "'," + JSONObject.quote(id == null ? "" : id) + ")");
    }
    private void endSession() {
        if (session) { session = false; srEv("end", ""); }
    }

    private static String firstText(Bundle b) {
        if (b == null) return "";
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return (r == null || r.isEmpty()) ? "" : r.get(0);
    }

    private final RecognitionListener listener = new RecognitionListener() {
        @Override public void onReadyForSpeech(Bundle p) { srEv("start", ""); }
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float v) {}
        @Override public void onBufferReceived(byte[] buf) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int t, Bundle p) {}
        @Override public void onPartialResults(Bundle b) {
            String t = firstText(b); if (session && !t.isEmpty()) srEv("result", t);
        }
        @Override public void onResults(Bundle b) {
            if (!session) return;
            String t = firstText(b); if (!t.isEmpty()) srEv("result", t);
            endSession();
        }
        @Override public void onError(int e) {
            if (!session) return;
            lastCode = e;
            // 5 = CLIENT, 8 = BUSY, 11 = SERVER_DISCONNECTED: máy Xiaomi hay gặp, tạo lại bộ nghe rồi thử lại
            if ((e == 5 || e == 8 || e == 11) && retries < 2) {
                retries++;
                killSr();
                h.postDelayed(() -> { if (session) listenNow(lastLang); }, 350);
                return;
            }
            // 12/13 = dịch vụ không có tiếng Việt, hoặc bộ nghe ngầm hỏng mãi: chuyển sang hộp thoại nghe nếu có
            if ((e == 12 || e == 13 || e == 5 || e == 8 || e == 11) && hasDialog()) {
                dialogMode = true; savePrefs();
                killSr();
                openDialog(lastLang);
                return;
            }
            String c;
            switch (e) {
                case SpeechRecognizer.ERROR_NO_MATCH:
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: c = "no-speech"; break;
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: c = "not-allowed"; break;
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: c = "network"; break;
                case 12: case 13: c = "language-not-supported"; break;
                case SpeechRecognizer.ERROR_SERVER:
                case SpeechRecognizer.ERROR_CLIENT:
                case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: c = "service-error"; break;
                default: c = "aborted";
            }
            if (e == SpeechRecognizer.ERROR_SERVER || e == SpeechRecognizer.ERROR_CLIENT || e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || e == 11) killSr();
            srEv("error", c);
            endSession();
        }
    };

    /** Chọn dịch vụ nhận giọng: ưu tiên Google, vì trên máy Xiaomi dịch vụ mặc định thường không có tiếng Việt. */
    private void pickService() {
        srComp = null; srName = "";
        try {
            List<ResolveInfo> l = getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0);
            String[] pref = {"com.google.android.googlequicksearchbox", "com.google.android.tts", "com.google.android.as"};
            ResolveInfo best = null; int bestRank = 99;
            if (l != null) for (ResolveInfo ri : l) {
                if (ri.serviceInfo == null) continue;
                int rank = 50;
                for (int k = 0; k < pref.length; k++) if (pref[k].equals(ri.serviceInfo.packageName)) rank = k;
                if (rank < bestRank) { bestRank = rank; best = ri; }
            }
            if (best != null && bestRank < pref.length) {
                srComp = new ComponentName(best.serviceInfo.packageName, best.serviceInfo.name);
                srName = "Google (" + best.serviceInfo.packageName + ")";
            } else if (best != null) {
                srName = "mặc định của máy (" + best.serviceInfo.packageName + ")";
            }
        } catch (Exception ignored) {}
    }

    private boolean hasDialog() {
        try {
            List<ResolveInfo> a = getPackageManager().queryIntentActivities(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH), 0);
            return a != null && !a.isEmpty();
        } catch (Exception e) { return false; }
    }

    private void killSr() {
        if (sr != null) { try { sr.cancel(); } catch (Exception ignored) {} try { sr.destroy(); } catch (Exception ignored) {} sr = null; }
    }

    private void savePrefs() {
        getSharedPreferences("mimi_sr", MODE_PRIVATE).edit().putBoolean("dialog", dialogMode).apply();
    }

    private Intent srIntent(String lang) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        i.putExtra("android.speech.extra.EXTRA_ADDITIONAL_LANGUAGES", new String[]{lang});
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        // Cho người nói ngừng nghỉ lâu hơn một chút trước khi máy cắt
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 1500L);
        return i;
    }

    private void openDialog(String lang) {
        if (dialogOpen) return;
        try {
            Intent i = srIntent(lang);
            i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Mimi đang nghe…");
            dialogOpen = true;
            startActivityForResult(i, REQ_SR);
            srEv("start", "");
        } catch (Exception ex) {
            dialogOpen = false;
            srEv("error", "service-not-allowed"); endSession();
        }
    }

    private void listenNow(String lang) {
        try {
            if (sr == null) {
                sr = srComp != null ? SpeechRecognizer.createSpeechRecognizer(this, srComp) : SpeechRecognizer.createSpeechRecognizer(this);
                sr.setRecognitionListener(listener);
            }
            sr.startListening(srIntent(lang));
        } catch (Exception ex) {
            killSr();
            if (hasDialog()) { dialogMode = true; savePrefs(); openDialog(lang); }
            else { srEv("error", "service-error"); endSession(); }
        }
    }

    private void startListen(String lang) {
        if (!hasMic()) {
            session = true; srEv("error", "not-allowed"); endSession();
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            return;
        }
        if (dialogOpen) return;
        lastLang = lang; retries = 0;
        boolean wasBusy = session;
        if (session) { if (sr != null) sr.cancel(); endSession(); }
        session = true;
        if (dialogMode) { openDialog(lang); return; }
        // Máy Xiaomi cần nghỉ một chút sau khi hủy lượt trước
        if (wasBusy) h.postDelayed(() -> { if (session) listenNow(lang); }, 200);
        else listenNow(lang);
    }

    /** Các hàm trang web gọi được qua window.MimiAndroid */
    private class Bridge {
        @JavascriptInterface public boolean hasSR() {
            return SpeechRecognizer.isRecognitionAvailable(MainActivity.this) || srComp != null || hasDialog();
        }
        @JavascriptInterface public String srInfo() {
            String m = dialogMode ? "hộp thoại Google" : "nghe ngầm";
            String n = srName.isEmpty() ? (hasDialog() ? "chỉ có hộp thoại" : "KHÔNG có dịch vụ nhận giọng") : srName;
            return "Android: " + n + " | cách nghe: " + m + (lastCode != 0 ? " | mã lỗi " + lastCode : "");
        }
        @JavascriptInterface public boolean getDialogMode() { return dialogMode; }
        @JavascriptInterface public void setDialogMode(final boolean on) {
            runOnUiThread(() -> { dialogMode = on; savePrefs(); killSr(); });
        }
        @JavascriptInterface public void startListen(final String lang) {
            runOnUiThread(() -> MainActivity.this.startListen(lang == null || lang.isEmpty() ? "vi-VN" : lang));
        }
        @JavascriptInterface public void stopListen() {
            runOnUiThread(() -> { if (sr != null) sr.stopListening(); });
        }
        @JavascriptInterface public void abortListen() {
            runOnUiThread(() -> { if (dialogOpen) return; if (sr != null) sr.cancel(); endSession(); });
        }
        @JavascriptInterface public void speak(String id, String text, String lang) {
            if (!ttsReady) { ttsEv("error", id); return; }
            try {
                tts.setLanguage(Locale.forLanguageTag(lang == null || lang.isEmpty() ? "vi-VN" : lang));
                Bundle p = new Bundle();
                tts.speak(text, TextToSpeech.QUEUE_ADD, p, id);
            } catch (Exception e) { ttsEv("error", id); }
        }
        @JavascriptInterface public void httpGet(final String id, final String url) {
            new Thread(() -> {
                int code = 0; String body = "";
                HttpURLConnection c = null;
                try {
                    String u = url;
                    for (int hop = 0; hop < 4; hop++) {
                        c = (HttpURLConnection) new URL(u).openConnection();
                        c.setConnectTimeout(10000); c.setReadTimeout(12000);
                        c.setInstanceFollowRedirects(true);
                        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) MimiApp/1.1");
                        c.setRequestProperty("Accept", "*/*");
                        code = c.getResponseCode();
                        if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                            u = new URL(new URL(u), c.getHeaderField("Location")).toString(); c.disconnect(); continue;
                        }
                        break;
                    }
                    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) {
                        ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; int total = 0;
                        while ((n = in.read(buf)) > 0 && total < 3_000_000) { bo.write(buf, 0, n); total += n; }
                        in.close(); body = new String(bo.toByteArray(), StandardCharsets.UTF_8);
                    }
                } catch (Exception e) { code = 0; body = ""; }
                finally { if (c != null) c.disconnect(); }
                js("window.__mimiHttp&&window.__mimiHttp(" + JSONObject.quote(id) + "," + code + "," + JSONObject.quote(body) + ")");
            }).start();
        }
        @JavascriptInterface public String unzipText(String b64, String want) {
            JSONObject out = new JSONObject();
            try {
                byte[] data = Base64.decode(b64, Base64.DEFAULT);
                String[] ws = want.split("\\|");
                ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(data));
                ZipEntry e;
                while ((e = z.getNextEntry()) != null) {
                    String n = e.getName(); boolean ok = false;
                    for (String w : ws) { if (w.endsWith("*") ? n.startsWith(w.substring(0, w.length() - 1)) : n.equals(w)) ok = true; }
                    if (!ok) continue;
                    ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int r;
                    while ((r = z.read(buf)) > 0 && bo.size() < 8_000_000) bo.write(buf, 0, r);
                    out.put(n, new String(bo.toByteArray(), StandardCharsets.UTF_8));
                }
                z.close();
            } catch (Exception ex) { return "{}"; }
            return out.toString();
        }
        @JavascriptInterface public String saveBase64(String name, String b64) {
            try { return saveBytes(name, Base64.decode(b64, Base64.DEFAULT), name.endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/octet-stream"); }
            catch (Exception e) { return ""; }
        }
        @JavascriptInterface public void printHtml(final String html, final String title) {
            runOnUiThread(() -> {
                final WebView pv = new WebView(MainActivity.this);
                printView = pv;
                pv.setWebViewClient(new WebViewClient() {
                    @Override public void onPageFinished(WebView v, String url) {
                        PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                        if (pm == null) return;
                        PrintDocumentAdapter ad = v.createPrintDocumentAdapter(title == null ? "Mimi" : title);
                        pm.print(title == null ? "Mimi" : title, ad, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                    }
                });
                pv.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            });
        }
        @JavascriptInterface public void setReminders(String json) { Rem.setAll(MainActivity.this, json); }
        @JavascriptInterface public boolean exactOk() { return Rem.exactOk(MainActivity.this); }
        @JavascriptInterface public void openExact() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 31) startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) {}
                }
            });
        }
        @JavascriptInterface public void askNotify() {
            runOnUiThread(() -> {
                Rem.channel(MainActivity.this);
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTI);
            });
        }
        @JavascriptInterface public String saveText(String name, String text) {
            return saveBytes(name, text.getBytes(StandardCharsets.UTF_8), name.endsWith(".csv") ? "text/csv" : name.endsWith(".json") ? "application/json" : name.endsWith(".html") ? "text/html" : "text/plain");
        }
        private String saveBytes(String name, byte[] bytes, String mime) {
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (u == null) return "";
                    try (OutputStream os = getContentResolver().openOutputStream(u)) { os.write(bytes); }
                    return "Thư mục Download/" + name;
                }
                File dir = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
                File f = new File(dir, name);
                try (FileOutputStream fo = new FileOutputStream(f)) { fo.write(bytes); }
                return f.getAbsolutePath();
            } catch (Exception e) { return ""; }
        }
        @JavascriptInterface public void stopSpeak() {
            if (tts != null) tts.stop();
        }
    }

    @Override
    protected void onPause() {
        visible = false;
        super.onPause();
        if (dialogOpen) return; // hộp thoại nghe của Google đang mở
        if (sr != null) sr.cancel();
        endSession();
    }

    @Override
    protected void onDestroy() {
        if (sr != null) { sr.destroy(); sr = null; }
        if (tts != null) { tts.shutdown(); tts = null; }
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    @Override
    protected void onResume() { super.onResume(); visible = true; js("window.__mimiSyncRem&&window.__mimiSyncRem()"); }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
