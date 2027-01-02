package vn.anthanh3.mimi;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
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
    static volatile MainActivity me = null;
    private static String pendingNhac = null;
    private boolean pageReady = false;

    /** Mimi đang mở thì báo cho trang hiện màn hình nhắc ngay (dự phòng khi trang không tự thấy). */
    static void nhacNow(String text, String id, boolean quiet) {
        MainActivity a = me; if (a == null) return;
        try { pendingNhac = new JSONObject().put("text", text).put("id", id == null ? "" : id).put("quiet", quiet).toString(); } catch (Exception e) { return; }
        a.runOnUiThread(() -> a.js("window.__mimiNhacAndroid&&window.__mimiNhacAndroid()"));
    }

    private void handleNhac(Intent i) {
        if (i == null || i.getStringExtra("nhac") == null) return;
        String text = i.getStringExtra("nhac"), id = i.getStringExtra("nid");
        try { pendingNhac = new JSONObject().put("text", text).put("id", id == null ? "" : id).put("quiet", i.getBooleanExtra("quiet", false)).toString(); } catch (Exception ignored) {}
        i.removeExtra("nhac");
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null && id != null) nm.cancel(id.hashCode());
        if (pageReady) js("window.__mimiNhacAndroid&&window.__mimiNhacAndroid()");
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); handleNhac(i); handleKhoa(i); }
    private boolean listenAfterLoad = false;
    private void lockFlags(boolean v) {
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(v); setTurnScreenOn(v); }
        else if (v) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    }
    /** Chạm thông báo "Chạm để gọi Mimi": hiện trên màn hình khóa và nghe ngay. */
    private void handleKhoa(Intent i) {
        if (i == null || !i.getBooleanExtra("khoa", false)) return;
        i.removeExtra("khoa");
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        if (pageReady) js("window.__mimiListen&&window.__mimiListen()"); else listenAfterLoad = true;
    }
    private PermissionRequest camReq;
    private WebView printView;
    private static final int REQ_FILE = 8, REQ_SHOT = 11, REQ_PHOTO = 12;
    /** Mở ứng dụng máy ảnh, ảnh ghi vào bộ nhớ tạm của Mimi. */
    private void openShot() {
        try {
            PhotoProvider.file(this).delete();
            Uri u = PhotoProvider.uri(this);
            Intent c = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u);
            c.setClipData(android.content.ClipData.newRawUri("", u));
            c.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(c, REQ_PHOTO);
        } catch (Exception e) {
            shotDone(null);
            android.widget.Toast.makeText(this, "Không mở được máy ảnh. Thầy cô dùng nút Chọn ảnh phiếu.", android.widget.Toast.LENGTH_LONG).show();
        }
    }
    private void shotDone(Uri u) { if (fileCb != null) { fileCb.onReceiveValue(u == null ? null : new Uri[]{u}); fileCb = null; } }
    private ValueCallback<Uri[]> fileCb;
    private WebView web;
    private SpeechRecognizer sr;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private boolean session = false; // đang có một lượt nghe

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        if (Build.VERSION.SDK_INT >= 35) { // Android 15 trở lên vẽ tràn viền: chừa chỗ cho thanh trạng thái, thanh điều hướng, bàn phím
            final boolean night = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
            android.widget.FrameLayout box = new android.widget.FrameLayout(this);
            box.setBackgroundColor(night ? 0xFF0F1A1C : 0xFFF2F5F6);
            box.addView(web, new android.widget.FrameLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
            box.setOnApplyWindowInsetsListener((vw, ins) -> {
                android.graphics.Insets pad = ins.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                vw.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
            setContentView(box);
            android.view.WindowInsetsController barC = getWindow().getInsetsController();
            int barM = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (barC != null) barC.setSystemBarsAppearance(night ? 0 : barM, barM);
        } else setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) { pageReady = true; if (listenAfterLoad) { listenAfterLoad = false; v.postDelayed(() -> js("window.__mimiListen&&window.__mimiListen()"), 1500); } }
        });
        me = this;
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
                if (params != null && params.isCaptureEnabled()) { // chụp phiếu: dùng ứng dụng máy ảnh của điện thoại (nét, tự lấy nét)
                    if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_SHOT);
                    else openShot();
                    return true;
                }
                boolean img = false;
                if (params != null && params.getAcceptTypes() != null) for (String t : params.getAcceptTypes()) if (t != null && t.startsWith("image/")) img = true;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(img ? "image/*" : "*/*");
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
                    @Override public void onRangeStart(String id, int start, int end, int frame) { js("window.__mimiTTS&&window.__mimiTTS('range'," + JSONObject.quote(id == null ? "" : id) + "," + start + ")"); }
                    @Override @Deprecated public void onError(String id) { ttsEv("error", id); }
                    @Override public void onError(String id, int code) { ttsEv("error", id); }
                });
            }
        });

        web.loadUrl("file:///android_asset/index.html");
        handleNhac(getIntent());
        handleKhoa(getIntent());
        if (LockNoti.on(this)) { lockFlags(true); LockNoti.show(this); }
        if (!hasMic()) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
    }

    private boolean hasMic() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private static final int REQ_BIO = 13;
    private void bioDone(boolean ok) { js("window.__mimiBio&&window.__mimiBio(" + ok + ")"); }
    private void askBio(String title) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.hardware.biometrics.BiometricPrompt.Builder b = new android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle(title);
                if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK | android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                else b.setDeviceCredentialAllowed(true);
                b.build().authenticate(new android.os.CancellationSignal(), getMainExecutor(), new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r) { bioDone(true); }
                    @Override public void onAuthenticationError(int code, CharSequence e) { bioDone(false); }
                });
                return;
            }
            android.app.KeyguardManager k = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            Intent i = k == null ? null : k.createConfirmDeviceCredentialIntent(title, null);
            if (i != null) startActivityForResult(i, REQ_BIO); else bioDone(false);
        } catch (Exception e) { bioDone(false); }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_BIO) { bioDone(res == RESULT_OK); return; }
        if (req == REQ_PHOTO) {
            File f = PhotoProvider.file(this);
            shotDone(f.length() > 0 && (res == RESULT_OK || f.length() > 10000) ? PhotoProvider.uri(this) : null);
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
        if (code == REQ_SHOT) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) openShot();
            else { shotDone(null); android.widget.Toast.makeText(this, "Mimi cần quyền Máy ảnh để chụp phiếu. Vào Cài đặt → Ứng dụng → Mimi → Quyền để bật.", android.widget.Toast.LENGTH_LONG).show(); }
        }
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
            String c;
            switch (e) {
                case SpeechRecognizer.ERROR_NO_MATCH:
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: c = "no-speech"; break;
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: c = "not-allowed"; break;
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: c = "network"; break;
                default: c = "aborted";
            }
            srEv("error", c);
            endSession();
        }
    };

    private void startListen(String lang) {
        if (!hasMic()) {
            session = true; srEv("error", "not-allowed"); endSession();
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            return;
        }
        try {
            if (sr == null) {
                sr = SpeechRecognizer.createSpeechRecognizer(this);
                sr.setRecognitionListener(listener);
            } else if (session) {
                sr.cancel(); endSession();
            }
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            session = true;
            sr.startListening(i);
        } catch (Exception ex) {
            session = true; srEv("error", "aborted"); endSession();
        }
    }

    /** Các hàm trang web gọi được qua window.MimiAndroid */
    private class Bridge {
        @JavascriptInterface public boolean hasSR() {
            return SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
        }
        @JavascriptInterface public void startListen(final String lang) {
            runOnUiThread(() -> MainActivity.this.startListen(lang == null || lang.isEmpty() ? "vi-VN" : lang));
        }
        @JavascriptInterface public void stopListen() {
            runOnUiThread(() -> { if (sr != null) sr.stopListening(); });
        }
        @JavascriptInterface public void abortListen() {
            runOnUiThread(() -> { if (sr != null) sr.cancel(); endSession(); });
        }
        @JavascriptInterface public void speak(String id, String text, String lang) {
            if (!ttsReady) { ttsEv("error", id); return; }
            try {
                tts.setLanguage(Locale.forLanguageTag(lang == null || lang.isEmpty() ? "vi-VN" : lang));
                tts.setSpeechRate(1.0f);
                Bundle p = new Bundle();
                tts.speak(text, TextToSpeech.QUEUE_ADD, p, id);
            } catch (Exception e) { ttsEv("error", id); }
        }
        @JavascriptInterface public void speakR(String id, String text, String lang, double rate) { // đọc với tốc độ riêng (0,7 – 1,3)
            if (!ttsReady) { ttsEv("error", id); return; }
            try {
                tts.setLanguage(Locale.forLanguageTag(lang == null || lang.isEmpty() ? "vi-VN" : lang));
                float r = (float) Math.max(0.5, Math.min(2.0, rate <= 0 ? 1.0 : rate));
                tts.setSpeechRate(r);
                tts.speak(text, TextToSpeech.QUEUE_ADD, new Bundle(), id);
            } catch (Exception e) { ttsEv("error", id); }
        }
        /** Gửi yêu cầu chấm bài viết tay tới đúng 2 dịch vụ AI (khóa của thầy, không lưu ở đây). */
        @JavascriptInterface public void httpPost(final String id, final String url, final String headersJson, final String body) {
            new Thread(() -> {
                int code = 0; String out = ""; HttpURLConnection c = null;
                try {
                    URL u = new URL(url); String h = u.getHost();
                    if (!"https".equals(u.getProtocol()) || !("api.anthropic.com".equals(h) || "generativelanguage.googleapis.com".equals(h))) throw new Exception("host");
                    c = (HttpURLConnection) u.openConnection(); c.setConnectTimeout(15000); c.setReadTimeout(120000); c.setRequestMethod("POST"); c.setDoOutput(true);
                    JSONObject hj = new JSONObject(headersJson == null ? "{}" : headersJson);
                    java.util.Iterator<String> it = hj.keys(); while (it.hasNext()) { String k = it.next(); c.setRequestProperty(k, hj.getString(k)); }
                    byte[] b = (body == null ? "" : body).getBytes(StandardCharsets.UTF_8); c.setFixedLengthStreamingMode(b.length);
                    java.io.OutputStream os = c.getOutputStream(); os.write(b); os.close();
                    code = c.getResponseCode(); InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) { ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; while ((n = in.read(buf)) > 0 && bo.size() < 3_000_000) bo.write(buf, 0, n); in.close(); out = new String(bo.toByteArray(), StandardCharsets.UTF_8); }
                } catch (Exception e) { code = 0; out = ""; }
                finally { if (c != null) c.disconnect(); }
                js("window.__mimiHttpP&&window.__mimiHttpP[" + JSONObject.quote(id) + "]&&window.__mimiHttpP[" + JSONObject.quote(id) + "]({status:" + code + ",body:" + JSONObject.quote(out) + "})");
            }).start();
        }
        @JavascriptInterface public void httpGet(final String id, final String url) {
            new Thread(() -> {
                int code = 0; String body = "";
                HttpURLConnection c = null;
                try {
                    String u = url;
                    if (!u.startsWith("https://")) throw new java.io.IOException("https");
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
        @JavascriptInterface public String takeNhac() { String s = pendingNhac; pendingNhac = null; return s == null ? "" : s; }
        @JavascriptInterface public void ackNhac(String id) {
            runOnUiThread(() -> {
                android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm != null && id != null) nm.cancel(id.hashCode());
                if (!LockNoti.on(MainActivity.this)) lockFlags(false); // chế độ màn hình khóa đang bật thì Mimi ở lại
            });
        }
        /** Khóa ứng dụng: máy có đặt khóa màn hình thì cho mở Mimi bằng vân tay, khuôn mặt hoặc khóa màn hình. */
        @JavascriptInterface public boolean bioOk() {
            android.app.KeyguardManager k = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            return k != null && k.isDeviceSecure();
        }
        @JavascriptInterface public void bioAsk(final String title) { runOnUiThread(() -> askBio(title)); }
        /** Đang bật khóa thì không để hình của Mimi trong danh sách ứng dụng gần đây. */
        @JavascriptInterface public void setPrivate(final boolean v) { runOnUiThread(() -> { if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!v); }); }
        @JavascriptInterface public boolean lockOn() { return LockNoti.on(MainActivity.this); }
        @JavascriptInterface public void setLock(final boolean v) { runOnUiThread(() -> { LockNoti.set(MainActivity.this, v); lockFlags(v); }); }
        @JavascriptInterface public void openLockPerm() {
            runOnUiThread(() -> {
                try { // Xiaomi: mục "Quyền khác" có "Hiển thị trên màn hình khóa"
                    Intent i = new Intent("miui.intent.action.APP_PERM_EDITOR");
                    i.setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity");
                    i.putExtra("extra_pkgname", getPackageName()); startActivity(i); return;
                } catch (Exception ignored) {}
                try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface public boolean overlayOk() { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(MainActivity.this); }
        @JavascriptInterface public void openOverlay() { openSet(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true); }
        @JavascriptInterface public boolean fsOk() {
            if (Build.VERSION.SDK_INT < 34) return true;
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return nm != null && nm.canUseFullScreenIntent();
        }
        @JavascriptInterface public void openFs() { if (Build.VERSION.SDK_INT >= 34) openSet(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, true); else openSet(Settings.ACTION_APP_NOTIFICATION_SETTINGS, false); }
        @JavascriptInterface public boolean batteryOk() {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            return Build.VERSION.SDK_INT < 23 || (pm != null && pm.isIgnoringBatteryOptimizations(getPackageName()));
        }
        @JavascriptInterface public void openBattery() { openSet(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, true); }
        @JavascriptInterface public void openAppInfo() { openSet(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true); }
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
        private void openSet(String action, boolean pkg) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(action);
                    if (pkg) i.setData(Uri.parse("package:" + getPackageName()));
                    else i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(i);
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) {}
                }
            });
        }
        @JavascriptInterface public void stopSpeak() {
            if (tts != null) tts.stop();
        }
    }

    @Override
    protected void onPause() {
        visible = false;
        super.onPause();
        if (sr != null) sr.cancel();
        endSession();
    }

    @Override
    protected void onDestroy() {
        if (me == this) me = null;
        if (sr != null) { sr.destroy(); sr = null; }
        if (tts != null) { tts.shutdown(); tts = null; }
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    @Override
    protected void onResume() { super.onResume(); visible = true; js("window.__mimiSyncRem&&window.__mimiSyncRem()"); }

    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(window.mimiBack && window.mimiBack()) ? 1 : 0", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String r) {
                if ("1".equals(r) || isFinishing()) return;
                if (web.canGoBack()) web.goBack(); else finish();
            }
        });
    }
}
