package vn.anthanh3.mimi;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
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
import java.util.Locale;

/** Mimi: mở index.html trong WebView, dùng nhận giọng nói và giọng đọc của Android. */
public class MainActivity extends Activity {
    private static final int REQ_MIC = 7;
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
                runOnUiThread(() -> req.grant(req.getResources()));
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

        web.loadUrl("file:///android_asset/index.html");
        if (!hasMic()) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
    }

    private boolean hasMic() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_MIC && hasMic() && web != null) web.reload();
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
        @JavascriptInterface public void stopSpeak() {
            if (tts != null) tts.stop();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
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
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
