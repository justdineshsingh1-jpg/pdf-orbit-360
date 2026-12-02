package com.jarvis.agent;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.telephony.SmsManager;
import android.text.TextUtils;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import java.io.InputStream;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {
    volatile boolean forceLocal = false;
    TextToSpeech tts; volatile boolean ttsReady = false;
    void initTts() {
        tts = new TextToSpeech(this, st -> {
            ttsReady = st == TextToSpeech.SUCCESS;
            if (ttsReady) tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { if (id != null && id.startsWith("last")) jsCall("window.onAndroidTtsDone&&window.onAndroidTtsDone()"); }
                @Override public void onError(String id) { jsCall("window.onAndroidTtsDone&&window.onAndroidTtsDone()"); }
            });
        });
    }
    WebResourceResponse localAsset(Uri u) {
        if (u == null || !APP_HOST.equals(u.getHost()) || u.getPath() == null || !u.getPath().startsWith("/pdf-orbit-360/jarvis")) return null;
        String path = u.getPath().substring("/pdf-orbit-360/jarvis".length());
        boolean lib = path.startsWith("/lib/");
        if (!lib && !forceLocal && isOnline()) return null;
        if (path.equals("") || path.equals("/")) path = "/index.html";
        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "application/javascript" : path.endsWith(".json") ? "application/json" : path.endsWith(".png") ? "image/png" : path.endsWith(".wasm") ? "application/wasm" : null;
        if (mime == null) return null;
        try {
            InputStream in = getAssets().open("www" + path);
            WebResourceResponse r = new WebResourceResponse(mime, path.endsWith(".wasm") ? null : "utf-8", in);
            java.util.HashMap<String, String> h = new java.util.HashMap<>(); h.put("Access-Control-Allow-Origin", "*"); h.put("Cache-Control", "no-cache"); r.setResponseHeaders(h);
            return r;
        } catch (Exception e) { return null; }
    }
    static boolean endCallStatic(Context c) {
        try {
            if (Build.VERSION.SDK_INT >= 28 && c.checkSelfPermission("android.permission.ANSWER_PHONE_CALLS") == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                boolean ok = ((android.telecom.TelecomManager) c.getSystemService(Context.TELECOM_SERVICE)).endCall();
                ((android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(77);
                return ok;
            }
        } catch (Exception ignored) {}
        return false;
    }
    void postCallNotification(String to) {
        try {
            android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
            if (nm.getNotificationChannel("jarvis_call") == null) nm.createNotificationChannel(new android.app.NotificationChannel("jarvis_call", "JARVIS calls", android.app.NotificationManager.IMPORTANCE_HIGH));
            android.app.PendingIntent end = android.app.PendingIntent.getBroadcast(this, 77, new Intent(this, CallEndReceiver.class), android.app.PendingIntent.FLAG_IMMUTABLE);
            android.app.Notification n = new android.app.Notification.Builder(this, "jarvis_call").setSmallIcon(android.R.drawable.sym_call_outgoing)
                .setContentTitle("Call by JARVIS").setContentText(to).setAutoCancel(true).setTimeoutAfter(30 * 60 * 1000L)
                .addAction(new android.app.Notification.Action.Builder(null, "End call", end).build()).build();
            nm.notify(77, n);
        } catch (Exception ignored) {}
    }
    void needPerm(String p) { if (Build.VERSION.SDK_INT >= 23 && !hasPerm(p)) runOnUiThread(() -> requestPermissions(new String[]{p}, 91)); }
    android.os.Bundle addonCall(String method, String arg, android.os.Bundle ex) {
        try { return getContentResolver().call(Uri.parse("content://com.jarvis.autosend.notifs"), method, arg, ex); } catch (Exception e) { return null; }
    }
    void nativeSay(String t) { try { if (ttsReady) tts.speak(t, TextToSpeech.QUEUE_FLUSH, null, "sys"); } catch (Exception ignored) {} }
    boolean pkgInstalled(String p) { try { getPackageManager().getPackageInfo(p, 0); return true; } catch (Exception e) { return false; } }
    String httpText(String url, String body) throws Exception {
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
        c.setConnectTimeout(6000); c.setReadTimeout(8000);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36");
        c.setRequestProperty("Accept-Language", "en-IN,en;q=0.9"); c.setRequestProperty("Cookie", "CONSENT=YES+1; SOCS=CAI");
        if (body != null) { c.setRequestMethod("POST"); c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json"); c.getOutputStream().write(body.getBytes("UTF-8")); }
        java.io.InputStream in = c.getInputStream(); java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(); byte[] buf = new byte[16384]; int n;
        while ((n = in.read(buf)) > 0 && bo.size() < 3_000_000) bo.write(buf, 0, n); in.close();
        return bo.toString("UTF-8");
    }
    String pickVideo(String t) {
        if (t == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"videoRenderer\":\\{\"videoId\":\"([\\w-]{11})\"").matcher(t);
        if (!m.find()) { m = java.util.regex.Pattern.compile("\"videoId\":\"([\\w-]{11})\"").matcher(t); if (!m.find()) return null; }
        String id = m.group(1), title = "";
        java.util.regex.Matcher tm = java.util.regex.Pattern.compile("\"title\":\\{\"runs\":\\[\\{\"text\":\"(.*?)\"").matcher(t);
        if (tm.find(m.end())) title = tm.group(1);
        return id + "|" + title;
    }
    String firstYoutube(String q) {
        try {
            JSONObject body = new JSONObject().put("query", q).put("context", new JSONObject().put("client",
                new JSONObject().put("clientName", "WEB").put("clientVersion", "2.20241126.01.00").put("hl", "en").put("gl", "IN")));
            String r = pickVideo(httpText("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", body.toString()));
            if (r != null) return r;
        } catch (Exception ignored) {}
        try { return pickVideo(httpText("https://www.youtube.com/results?hl=en&search_query=" + java.net.URLEncoder.encode(q, "UTF-8"), null)); }
        catch (Exception e) { return null; }
    }
    void openVideoId(String id, boolean music) {
        String ytm = "com.google.android.apps.youtube.music";
        boolean useMusic = music && pkgInstalled(ytm);
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse((useMusic ? "https://music.youtube.com/watch?v=" : "https://www.youtube.com/watch?v=") + id));
        if (useMusic) i.setPackage(ytm); else if (pkgInstalled("com.google.android.youtube")) i.setPackage("com.google.android.youtube");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); startActivity(i);
    }
    void jsCall(String js) { runOnUiThread(() -> { if (webView != null) webView.evaluateJavascript(js, null); }); }

    boolean isOnline() {
        try { ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkCapabilities nc = cm.getNetworkCapabilities(cm.getActiveNetwork());
            return nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (Exception e) { return true; }
    }
    static final String APP_URL = "https://justdineshsingh1-jpg.github.io/pdf-orbit-360/jarvis/";
    static final String APP_HOST = "justdineshsingh1-jpg.github.io";
    private static final int REQ_PERMS = 1001, REQ_FILE = 1002;
    static MainActivity instance;
    static final String PERM = "com.jarvis.permission.AUTOSEND";
    private final BroadcastReceiver resultRx = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            String json = i.getStringExtra("json");
            reportAutoSend(json == null ? "{\"ok\":false}" : json);
        }
    };
    boolean addonInstalled() {
        try { getPackageManager().getPackageInfo("com.jarvis.autosend", 0); return true; } catch (Exception e) { return false; }
    }

    private WebView webView;
    private SpeechRecognizer speechRecognizer;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermission;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        instance = this;
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(Color.BLACK);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " JarvisAgentApp/3");

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null) return false;
                Uri u = Uri.parse(url);
                if ("https".equals(u.getScheme()) && APP_HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/pdf-orbit-360/jarvis")) return false;
                openExternal(url);
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) { return localAsset(req.getUrl()); }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                if (failingUrl == null || !failingUrl.startsWith(APP_URL)) return;
                if (!forceLocal) { forceLocal = true; view.loadUrl(APP_URL); return; }
                String html = "<html><body style='background:#000;color:#e4e4e7;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;text-align:center;padding:24px'>"
                        + "<h2 style='color:#38bdf8'>J.A.R.V.I.S. is offline</h2><p style='color:#a1a1aa'>Check your internet connection.</p>"
                        + "<button onclick=\"location.href='" + APP_URL + "'\" style='margin-top:16px;padding:12px 24px;border-radius:999px;border:none;background:#38bdf8;color:#000;font-weight:bold'>Retry</button></body></html>";
                view.loadDataWithBaseURL(APP_URL, html, "text/html", "utf-8", null);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean ours = request.getOrigin() != null && APP_HOST.equals(request.getOrigin().getHost());
                    if (!ours) { request.deny(); return; }
                    if (hasPerm(Manifest.permission.RECORD_AUDIO)) request.grant(request.getResources());
                    else { pendingWebPermission = request; askPerms(); }
                });
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                boolean ours = origin != null && origin.contains(APP_HOST);
                callback.invoke(origin, ours && hasPerm(Manifest.permission.ACCESS_FINE_LOCATION), false);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = cb;
                try { startActivityForResult(params.createIntent(), REQ_FILE); }
                catch (Exception e) { filePathCallback = null; return false; }
                return true;
            }
        });

        askPerms();
        initTts();
        IntentFilter f = new IntentFilter("com.jarvis.agent.AUTOSEND_RESULT");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(resultRx, f, PERM, null, Context.RECEIVER_EXPORTED);
        else registerReceiver(resultRx, f, PERM, null);
        if (Build.VERSION.SDK_INT >= 24) {
            try {
                android.webkit.ServiceWorkerController.getInstance().setServiceWorkerClient(new android.webkit.ServiceWorkerClient() {
                    @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest req) { return localAsset(req.getUrl()); }
                });
            } catch (Exception ignored) {}
        }
        webView.loadUrl(APP_URL);
    }

    boolean hasPerm(String p) {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    void askPerms() {
        if (Build.VERSION.SDK_INT < 23) return;
        String[] all = {Manifest.permission.RECORD_AUDIO, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.READ_CONTACTS,
                Manifest.permission.SEND_SMS, Manifest.permission.CALL_PHONE, "android.permission.POST_NOTIFICATIONS"};
        ArrayList<String> need = new ArrayList<>();
        for (String p : all) {
            if (p.equals("android.permission.POST_NOTIFICATIONS") && Build.VERSION.SDK_INT < 33) continue;
            if (!hasPerm(p)) need.add(p);
        }
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), REQ_PERMS);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (pendingWebPermission != null) {
            if (hasPerm(Manifest.permission.RECORD_AUDIO)) pendingWebPermission.grant(pendingWebPermission.getResources());
            else pendingWebPermission.deny();
            pendingWebPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE && filePathCallback != null) {
            filePathCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            filePathCallback = null;
        }
    }

    @Override
    protected void onPause() { super.onPause(); HeyJarvisService.foreground = false; }

    @Override
    protected void onResume() {
        super.onResume();
        HeyJarvisService.foreground = true;
        callJs("window.onAppResume && window.onAppResume()");
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }

    void callJs(final String script) {
        runOnUiThread(() -> { if (webView != null) webView.evaluateJavascript(script, null); });
    }

    void openExternal(String url) {
        try {
            Intent i = url.startsWith("intent:") ? Intent.parseUri(url, Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            Toast.makeText(this, "No app can open this", Toast.LENGTH_SHORT).show();
        }
    }

    static String digits(String phone) {
        String p = phone == null ? "" : phone.replaceAll("[^0-9+]", "");
        if (p.startsWith("+")) return p.substring(1);
        if (p.startsWith("00")) return p.substring(2);
        if (p.length() == 10) return "91" + p;                 // Indian mobile without country code
        if (p.length() == 11 && p.startsWith("0")) return "91" + p.substring(1);
        return p;
    }

    boolean accessibilityOn() {
        String enabled = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (enabled == null) return false;
        return enabled.contains("com.jarvis.autosend/");
    }

    private void initSpeechRecognizer() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) return;
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            public void onReadyForSpeech(Bundle b) { callJs("window.onAndroidSpeechStart&&window.onAndroidSpeechStart()"); }
            public void onBeginningOfSpeech() {}
            public void onRmsChanged(float r) {}
            public void onBufferReceived(byte[] b) {}
            public void onEndOfSpeech() { callJs("window.onAndroidSpeechEnd&&window.onAndroidSpeechEnd()"); }
            public void onError(int e) {
                boolean retry = (e == 3 || e == 5 || e == 8 || e == 11 || e == 12 || e == 13) && !srRetried;
                try { speechRecognizer.destroy(); } catch (Exception ignored) {}
                speechRecognizer = null;
                if (retry) { srRetried = true; if (e == 12 || e == 13) srNoOffline = true; new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> startRec(srLang), 400); return; }
                callJs("window.onAndroidSpeechError&&window.onAndroidSpeechError(" + e + ")");
            }
            public void onResults(Bundle r) {
                ArrayList<String> m = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (m != null && !m.isEmpty()) callJs("window.onAndroidSpeechResult&&window.onAndroidSpeechResult(" + JSONObject.quote(m.get(0)) + ")");
                else callJs("window.onAndroidSpeechError&&window.onAndroidSpeechError(7)");
            }
            public void onPartialResults(Bundle r) {
                ArrayList<String> m = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (m != null && !m.isEmpty()) callJs("window.onAndroidSpeechPartial&&window.onAndroidSpeechPartial(" + JSONObject.quote(m.get(0)) + ")");
            }
            public void onEvent(int t, Bundle b) {}
        });
    }

    boolean srRetried = false, srNoOffline = false; String srLang = "en-IN";
    void startRec(String lang) {
        try { if (speechRecognizer != null) speechRecognizer.destroy(); } catch (Exception ignored) {}
        speechRecognizer = null; initSpeechRecognizer();
        if (speechRecognizer == null) { callJs("window.onAndroidSpeechError&&window.onAndroidSpeechError(-1)"); return; }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, TextUtils.isEmpty(lang) ? Locale.getDefault().toString() : lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
        if (!srNoOffline && !isOnline()) i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        try { speechRecognizer.startListening(i); } catch (Exception e) { callJs("window.onAndroidSpeechError&&window.onAndroidSpeechError(-2)"); }
    }

    /** Live location: freshest fix from GPS / network (works offline) + street address from the phone's geocoder. */
    String locationJson() {
        JSONObject o = new JSONObject();
        try {
            if (!hasPerm(Manifest.permission.ACCESS_FINE_LOCATION) && !hasPerm(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 77));
                return o.put("error", "location permission needed").toString();
            }
            final android.location.LocationManager lm = (android.location.LocationManager) getSystemService(LOCATION_SERVICE);
            android.location.Location best = null;
            for (String p : lm.getProviders(true)) {
                try { android.location.Location l = lm.getLastKnownLocation(p); if (l != null && (best == null || l.getTime() > best.getTime() + 30000 || (Math.abs(l.getTime() - best.getTime()) <= 30000 && l.getAccuracy() < best.getAccuracy()))) best = l; } catch (SecurityException ignored) {}
            }
            if (best == null || System.currentTimeMillis() - best.getTime() > 120000) { // stale: ask for a fresh fix, wait up to 8 s
                final android.location.Location[] got = {null};
                final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
                final String prov = lm.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER) ? android.location.LocationManager.GPS_PROVIDER : android.location.LocationManager.NETWORK_PROVIDER;
                final android.location.LocationListener ll = new android.location.LocationListener() {
                    public void onLocationChanged(android.location.Location l) { got[0] = l; latch.countDown(); }
                    public void onStatusChanged(String p, int s, Bundle b) {}
                    public void onProviderEnabled(String p) {}
                    public void onProviderDisabled(String p) {}
                };
                runOnUiThread(() -> { try { lm.requestLocationUpdates(prov, 0, 0, ll, android.os.Looper.getMainLooper()); } catch (Exception e) { latch.countDown(); } });
                latch.await(8, java.util.concurrent.TimeUnit.SECONDS);
                runOnUiThread(() -> { try { lm.removeUpdates(ll); } catch (Exception ignored) {} });
                if (got[0] != null) best = got[0];
            }
            if (best == null) return o.put("error", "no GPS fix – turn on Location").toString();
            o.put("lat", best.getLatitude()).put("lon", best.getLongitude()).put("acc", best.getAccuracy()).put("ageSec", (System.currentTimeMillis() - best.getTime()) / 1000);
            try {
                java.util.List<android.location.Address> a = new android.location.Geocoder(this, new Locale("en", "IN")).getFromLocation(best.getLatitude(), best.getLongitude(), 1);
                if (a != null && !a.isEmpty()) { StringBuilder sb = new StringBuilder(); for (int k = 0; k <= a.get(0).getMaxAddressLineIndex(); k++) sb.append(k > 0 ? ", " : "").append(a.get(0).getAddressLine(k)); o.put("address", sb.toString()); }
            } catch (Exception ignored) {}
            return o.toString();
        } catch (Exception e) { return "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
    }

    /** Called by AutoSendService after it pressed (or failed to press) Send. */
    static void reportAutoSend(final String json) {
        MainActivity a = instance;
        if (a == null) return;
        a.callJs("window.onAutoSendResult&&window.onAutoSendResult(" + JSONObject.quote(json) + ")");
    }

    public class AndroidBridge {
        @JavascriptInterface public String platform() { return "jarvis-apk-3"; }
        @JavascriptInterface public boolean hasMicPermission() { return hasPerm(Manifest.permission.RECORD_AUDIO); }
        @JavascriptInterface public void requestMicPermission() { runOnUiThread(MainActivity.this::askPerms); }
        @JavascriptInterface public boolean isAutoSendEnabled() { return accessibilityOn(); }

        @JavascriptInterface public boolean isAutoSendInstalled() { return addonInstalled(); }
        @JavascriptInterface public void openAutoSendSettings() {
            runOnUiThread(() -> {
                if (!addonInstalled()) { openExternal(APP_URL + "JARVIS-AutoSend.apk"); return; }
                Toast.makeText(MainActivity.this, "Find \"JARVIS Auto-Send\" → turn it ON", Toast.LENGTH_LONG).show();
                Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            });
        }

        @JavascriptInterface
        public String getDeviceStatusJson() {
            try {
                JSONObject o = new JSONObject();
                BatteryManager bm = (BatteryManager) getSystemService(BATTERY_SERVICE);
                if (bm != null) {
                    o.put("battery", bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) + "%");
                    if (Build.VERSION.SDK_INT >= 23) o.put("charging", bm.isCharging());
                }
                o.put("autoSendEnabled", accessibilityOn());
                o.put("micGranted", hasPerm(Manifest.permission.RECORD_AUDIO));
                o.put("smsGranted", hasPerm(Manifest.permission.SEND_SMS));
                o.put("model", Build.MANUFACTURER + " " + Build.MODEL);
                o.put("android", Build.VERSION.RELEASE);
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        /** Opens the WhatsApp chat with the text filled in and lets AutoSendService press Send. */
        @JavascriptInterface
        public String sendWhatsApp(String phone, String message, boolean auto) {
            try {
                String p = digits(phone);
                String pkg = null;
                PackageManager pm = getPackageManager();
                for (String cand : new String[]{"com.whatsapp", "com.whatsapp.w4b"}) {
                    try { pm.getPackageInfo(cand, 0); pkg = cand; break; } catch (Exception ignored) {}
                }
                if (pkg == null) return "{\"ok\":false,\"error\":\"WhatsApp is not installed\"}";
                boolean canAuto = auto && accessibilityOn();
                if (canAuto) {
                    Intent arm = new Intent("com.jarvis.autosend.ARM");
                    arm.setPackage("com.jarvis.autosend");
                    arm.putExtra("pkg", pkg);
                    sendBroadcast(arm, PERM);
                    try { Thread.sleep(150); } catch (InterruptedException ignored) {}
                }
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?phone=" + p + "&text=" + Uri.encode(message == null ? "" : message)));
                i.setPackage(pkg);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return canAuto ? "{\"ok\":true,\"mode\":\"auto\"}" : "{\"ok\":true,\"mode\":\"manual\",\"needsAccessibility\":" + (auto && !accessibilityOn()) + "}";
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
            }
        }

        @JavascriptInterface
        public boolean openWhatsApp(String phone, String message) {
            try { return new JSONObject(sendWhatsApp(phone, message, false)).optBoolean("ok"); } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public String sendSms(String phone, String message) {
            try {
                if (!hasPerm(Manifest.permission.SEND_SMS)) { runOnUiThread(MainActivity.this::askPerms); return "{\"ok\":false,\"error\":\"SMS permission not granted\"}"; }
                SmsManager sm = Build.VERSION.SDK_INT >= 31 ? getSystemService(SmsManager.class) : SmsManager.getDefault();
                ArrayList<String> parts = sm.divideMessage(message == null ? "" : message);
                String to = phone.replaceAll("[^0-9+]", "");
                if (parts.size() > 1) sm.sendMultipartTextMessage(to, null, parts, null, null);
                else sm.sendTextMessage(to, null, message, null, null);
                return "{\"ok\":true}";
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
            }
        }

        @JavascriptInterface
        public String callNow(String phone) {
            try {
                String to = phone.replaceAll("[^0-9+]", "");
                boolean direct = hasPerm(Manifest.permission.CALL_PHONE);
                Intent i = new Intent(direct ? Intent.ACTION_CALL : Intent.ACTION_DIAL, Uri.parse("tel:" + to));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                if (direct) { needPerm("android.permission.ANSWER_PHONE_CALLS"); postCallNotification(to); }
                return "{\"ok\":true,\"direct\":" + direct + "}";
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
            }
        }

        /** Searches the phone's contacts by name: [{name, phones[], emails[]}] */
        @JavascriptInterface
        public String findContacts(String query) {
            JSONArray out = new JSONArray();
            if (!hasPerm(Manifest.permission.READ_CONTACTS) || TextUtils.isEmpty(query)) return out.toString();
            try (Cursor c = getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{ContactsContract.CommonDataKinds.Phone.CONTACT_ID, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER},
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?", new String[]{"%" + query + "%"}, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)) {
                JSONObject cur = null; String curId = "";
                while (c != null && c.moveToNext() && out.length() < 8) {
                    String id = c.getString(0);
                    if (cur == null || !id.equals(curId)) {
                        cur = new JSONObject(); cur.put("name", c.getString(1)); cur.put("phones", new JSONArray()); cur.put("emails", new JSONArray());
                        out.put(cur); curId = id;
                        try (Cursor e = getContentResolver().query(ContactsContract.CommonDataKinds.Email.CONTENT_URI,
                                new String[]{ContactsContract.CommonDataKinds.Email.ADDRESS}, ContactsContract.CommonDataKinds.Email.CONTACT_ID + "=?", new String[]{id}, null)) {
                            while (e != null && e.moveToNext()) cur.getJSONArray("emails").put(e.getString(0));
                        }
                    }
                    String num = c.getString(2).replaceAll("\\s", "");
                    JSONArray ph = cur.getJSONArray("phones");
                    boolean dup = false;
                    for (int k = 0; k < ph.length(); k++) if (ph.getString(k).equals(num)) dup = true;
                    if (!dup) ph.put(num);
                }
            } catch (Exception ignored) {}
            return out.toString();
        }

        @JavascriptInterface
        public boolean openEmail(String to, String subject, String body) {
            try {
                Intent i = new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + Uri.encode(to == null ? "" : to)));
                if (!TextUtils.isEmpty(subject)) i.putExtra(Intent.EXTRA_SUBJECT, subject);
                if (!TextUtils.isEmpty(body)) i.putExtra(Intent.EXTRA_TEXT, body);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public boolean openApp(String appName) {
            String app = appName == null ? "" : appName.toLowerCase(Locale.ROOT).trim();
            try {
                if (app.contains("camera")) { startActivity(new Intent("android.media.action.STILL_IMAGE_CAMERA").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; }
                if (app.contains("setting")) { startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; }
                PackageManager pm = getPackageManager();
                Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
                for (android.content.pm.ResolveInfo ri : pm.queryIntentActivities(main, 0)) {
                    String label = String.valueOf(ri.loadLabel(pm)).toLowerCase(Locale.ROOT);
                    if (label.equals(app) || label.contains(app) || ri.activityInfo.packageName.toLowerCase(Locale.ROOT).contains(app.replace(" ", ""))) {
                        Intent li = pm.getLaunchIntentForPackage(ri.activityInfo.packageName);
                        if (li != null) { li.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(li); return true; }
                    }
                }
            } catch (Exception ignored) {}
            return false;
        }

        @JavascriptInterface
        public boolean openUrl(String url) {
            if (TextUtils.isEmpty(url)) return false;
            runOnUiThread(() -> openExternal(url.trim()));
            return true;
        }

        @JavascriptInterface
        public boolean scheduleReminder(String id, String title, long at) { return ReminderReceiver.schedule(MainActivity.this, id, title, at); }
        @JavascriptInterface public boolean scheduleRepeating(String id, String title, long at, long repeatMs) { return ReminderReceiver.schedule(MainActivity.this, id, title, at, repeatMs); }
        @JavascriptInterface public String endCall() {
            if (Build.VERSION.SDK_INT < 28) return "{\"ok\":false,\"error\":\"Needs Android 9+\"}";
            if (!hasPerm("android.permission.ANSWER_PHONE_CALLS")) { needPerm("android.permission.ANSWER_PHONE_CALLS"); return "{\"ok\":false,\"error\":\"Allow the Phone call permission JARVIS just asked for, then try again\"}"; }
            return "{\"ok\":" + endCallStatic(MainActivity.this) + "}";
        }
        @JavascriptInterface public String acceptCall() {
            try {
                if (!hasPerm("android.permission.ANSWER_PHONE_CALLS")) { needPerm("android.permission.ANSWER_PHONE_CALLS"); return "{\"ok\":false,\"error\":\"permission needed\"}"; }
                ((android.telecom.TelecomManager) getSystemService(Context.TELECOM_SERVICE)).acceptRingingCall(); return "{\"ok\":true}";
            } catch (Exception e) { return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
        }
        @JavascriptInterface public boolean takePhoto(String facing, int delayMs) {
            if (!hasPerm(Manifest.permission.CAMERA)) { needPerm(Manifest.permission.CAMERA); return false; }
            PhotoTaker.take(MainActivity.this, "front".equals(facing), delayMs, j -> callJs("window.onPhotoTaken&&window.onPhotoTaken(" + JSONObject.quote(j) + ")"));
            return true;
        }
        @JavascriptInterface public String notifStatus() {
            if (!pkgInstalled("com.jarvis.autosend")) return "{\"installed\":false}";
            android.os.Bundle b = addonCall("status", null, null);
            return b == null ? "{\"installed\":true,\"enabled\":false,\"old\":true}" : b.getString("json");
        }
        @JavascriptInterface public String listNotifications(String app, int minutes, int limit) {
            android.os.Bundle ex = new android.os.Bundle(); ex.putLong("since", System.currentTimeMillis() - Math.max(1, minutes) * 60_000L); ex.putInt("limit", Math.max(1, Math.min(100, limit)));
            android.os.Bundle b = addonCall("list", app, ex);
            return b == null ? "{\"error\":\"Install/update the JARVIS Auto-Send add-on v2 and turn on its notification access\"}" : b.getString("json");
        }
        @JavascriptInterface public String replyNotification(String key, String text) {
            android.os.Bundle ex = new android.os.Bundle(); ex.putString("text", text);
            android.os.Bundle b = addonCall("reply", key, ex);
            return b == null ? "{\"ok\":false,\"error\":\"add-on not available\"}" : b.getString("json");
        }
        @JavascriptInterface public void openNotifAccess() {
            try { Intent i = new Intent(); i.setClassName("com.jarvis.autosend", "com.jarvis.autosend.SetupActivity"); i.putExtra("notif", true); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); }
            catch (Exception e) { Intent i = new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); }
        }
        @JavascriptInterface public boolean cancelReminder(String id) { return ReminderReceiver.cancel(MainActivity.this, id); }

        @JavascriptInterface public String deviceControl(String action, String value) {
            JSONObject o = new JSONObject();
            try {
                android.media.AudioManager am = (android.media.AudioManager) getSystemService(Context.AUDIO_SERVICE);
                int S = android.media.AudioManager.STREAM_MUSIC, max = am.getStreamMaxVolume(S);
                String a = action == null ? "" : action.toLowerCase(Locale.ROOT); String v = value == null ? "" : value.trim();
                switch (a) {
                    case "volume_up": am.adjustStreamVolume(S, android.media.AudioManager.ADJUST_RAISE, android.media.AudioManager.FLAG_SHOW_UI);
                        if (!v.isEmpty()) for (int k = 1; k < Math.min(10, Integer.parseInt(v.replaceAll("\\D", "0"))); k++) am.adjustStreamVolume(S, android.media.AudioManager.ADJUST_RAISE, 0); break;
                    case "volume_down": am.adjustStreamVolume(S, android.media.AudioManager.ADJUST_LOWER, android.media.AudioManager.FLAG_SHOW_UI);
                        if (!v.isEmpty()) for (int k = 1; k < Math.min(10, Integer.parseInt(v.replaceAll("\\D", "0"))); k++) am.adjustStreamVolume(S, android.media.AudioManager.ADJUST_LOWER, 0); break;
                    case "volume_set": { int pc = Math.max(0, Math.min(100, Integer.parseInt(v.replaceAll("[^0-9]", "")))); am.setStreamVolume(S, Math.round(max * pc / 100f), android.media.AudioManager.FLAG_SHOW_UI); break; }
                    case "mute": am.adjustStreamVolume(S, android.media.AudioManager.ADJUST_MUTE, android.media.AudioManager.FLAG_SHOW_UI); break;
                    case "unmute": am.adjustStreamVolume(S, android.media.AudioManager.ADJUST_UNMUTE, android.media.AudioManager.FLAG_SHOW_UI); break;
                    case "flashlight_on": case "flashlight_off": {
                        android.hardware.camera2.CameraManager cm = (android.hardware.camera2.CameraManager) getSystemService(Context.CAMERA_SERVICE);
                        String cam = null;
                        for (String id : cm.getCameraIdList()) { Boolean f = cm.getCameraCharacteristics(id).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE); if (f != null && f) { cam = id; break; } }
                        if (cam == null) return o.put("ok", false).put("error", "No flashlight on this phone").toString();
                        cm.setTorchMode(cam, a.endsWith("on")); break; }
                    case "media_play": case "media_pause": case "media_toggle": case "media_next": case "media_previous": case "media_stop": {
                        int key = a.equals("media_play") ? android.view.KeyEvent.KEYCODE_MEDIA_PLAY : a.equals("media_pause") ? android.view.KeyEvent.KEYCODE_MEDIA_PAUSE
                            : a.equals("media_next") ? android.view.KeyEvent.KEYCODE_MEDIA_NEXT : a.equals("media_previous") ? android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS
                            : a.equals("media_stop") ? android.view.KeyEvent.KEYCODE_MEDIA_STOP : android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
                        am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, key));
                        am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, key)); break; }
                    case "alarm_set": { // value "HH:MM|label|days" days like 2,3,4 (Calendar.MONDAY=2)
                        String[] p = v.split("\\|"); String[] hm = p[0].split(":");
                        Intent i = new Intent(android.provider.AlarmClock.ACTION_SET_ALARM);
                        i.putExtra(android.provider.AlarmClock.EXTRA_HOUR, Integer.parseInt(hm[0].trim()));
                        i.putExtra(android.provider.AlarmClock.EXTRA_MINUTES, hm.length > 1 ? Integer.parseInt(hm[1].trim()) : 0);
                        if (p.length > 1 && !p[1].isEmpty()) i.putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, p[1]);
                        if (p.length > 2 && !p[2].isEmpty()) { ArrayList<Integer> d = new ArrayList<>(); for (String x : p[2].split(",")) d.add(Integer.parseInt(x.trim())); i.putExtra(android.provider.AlarmClock.EXTRA_DAYS, d); }
                        i.putExtra(android.provider.AlarmClock.EXTRA_SKIP_UI, true); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); break; }
                    case "timer_set": { String[] p = v.split("\\|");
                        Intent i = new Intent(android.provider.AlarmClock.ACTION_SET_TIMER);
                        i.putExtra(android.provider.AlarmClock.EXTRA_LENGTH, Integer.parseInt(p[0].trim()));
                        if (p.length > 1) i.putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, p[1]);
                        i.putExtra(android.provider.AlarmClock.EXTRA_SKIP_UI, true); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); break; }
                    case "alarms_show": { Intent i = new Intent(android.provider.AlarmClock.ACTION_SHOW_ALARMS); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); break; }
                    case "brightness_set": {
                        int pc = Math.max(1, Math.min(100, Integer.parseInt(v.replaceAll("[^0-9]", ""))));
                        if (android.provider.Settings.System.canWrite(MainActivity.this)) {
                            android.provider.Settings.System.putInt(getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS_MODE, 0);
                            android.provider.Settings.System.putInt(getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS, Math.round(255 * pc / 100f));
                        } else {
                            Intent i = new Intent(android.provider.Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + getPackageName()));
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i);
                            return o.put("ok", false).put("needsPermission", "Turn on 'Modify system settings' for JARVIS once, then ask again").toString();
                        } break; }
                    case "wifi": case "bluetooth": case "mobile_data": case "location": case "battery": case "display": case "sound": {
                        String act = a.equals("wifi") ? (Build.VERSION.SDK_INT >= 29 ? android.provider.Settings.Panel.ACTION_WIFI : android.provider.Settings.ACTION_WIFI_SETTINGS)
                            : a.equals("bluetooth") ? android.provider.Settings.ACTION_BLUETOOTH_SETTINGS : a.equals("mobile_data") ? (Build.VERSION.SDK_INT >= 29 ? android.provider.Settings.Panel.ACTION_INTERNET_CONNECTIVITY : android.provider.Settings.ACTION_DATA_ROAMING_SETTINGS)
                            : a.equals("location") ? android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS : a.equals("battery") ? Intent.ACTION_POWER_USAGE_SUMMARY
                            : a.equals("display") ? android.provider.Settings.ACTION_DISPLAY_SETTINGS : android.provider.Settings.ACTION_SOUND_SETTINGS;
                        Intent i = new Intent(act); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i);
                        return o.put("ok", true).put("note", "Opened the " + a + " switch; Android lets only the user flip it").toString(); }
                    default: return o.put("ok", false).put("error", "Unknown action " + action).toString();
                }
                return o.put("ok", true).put("action", a).put("volumePercent", Math.round(100f * am.getStreamVolume(S) / Math.max(1, max))).toString();
            } catch (Exception e) { try { return o.put("ok", false).put("error", String.valueOf(e.getMessage())).toString(); } catch (Exception x) { return "{\"ok\":false}"; } }
        }

        @JavascriptInterface public boolean listenNow(String lang) { if (!hasPerm(Manifest.permission.RECORD_AUDIO)) return false; return HeyJarvisService.listenNow(); }
        @JavascriptInterface public String getLocation() { return locationJson(); }
        @JavascriptInterface public void startListening() { startListeningWithLang(Locale.getDefault().toString()); }

        @JavascriptInterface
        public void startListeningWithLang(final String lang) {
            runOnUiThread(() -> {
                if (!hasPerm(Manifest.permission.RECORD_AUDIO)) { askPerms(); return; }
                srRetried = false; srLang = lang;
                boolean svc = HeyJarvisService.running;
                HeyJarvisService.pauseFor(15000);
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> startRec(lang), svc ? 350 : 0);
            });
        }

        @JavascriptInterface public boolean heyJarvisStart(String lang) {
            if (!hasPerm(Manifest.permission.RECORD_AUDIO)) { runOnUiThread(MainActivity.this::askPerms); return false; }
            try { HeyJarvisService.start(MainActivity.this, lang); return true; } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void heyJarvisStop() { HeyJarvisService.stop(MainActivity.this); }
        @JavascriptInterface public boolean heyJarvisRunning() { return HeyJarvisService.running; }
        @JavascriptInterface public void bgResume() { HeyJarvisService.resume(); }
        @JavascriptInterface public String playMedia(String query, String kind) {
            try {
                JSONObject o = new JSONObject(); boolean music = !"video".equals(kind);
                String r = firstYoutube(query);
                if (r != null) {
                    String id = r.substring(0, 11), title = r.substring(12);
                    openVideoId(id, music);
                    return o.put("ok", true).put("playing", true).put("app", music && pkgInstalled("com.google.android.apps.youtube.music") ? "YouTube Music" : "YouTube").put("title", title).toString();
                }
                String[] apps = {"com.spotify.music", "com.jio.media.jiobeats", "com.google.android.apps.youtube.music"};
                if (music) for (String p : apps) {
                    if (!pkgInstalled(p)) continue;
                    Intent i = new Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH);
                    i.putExtra(android.app.SearchManager.QUERY, query); i.putExtra(android.provider.MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*");
                    i.setPackage(p); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (i.resolveActivity(getPackageManager()) == null) continue;
                    startActivity(i); return o.put("ok", true).put("app", p).put("note", "asked the app to play; it may need a tap").toString();
                }
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(query)));
                if (pkgInstalled("com.google.android.youtube")) i.setPackage("com.google.android.youtube");
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i);
                return o.put("ok", false).put("note", "Could not find the video (no internet?); opened YouTube search").toString();
            } catch (Exception e) { return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
        }
        @JavascriptInterface public boolean ttsAvailable() { return ttsReady; }
        @JavascriptInterface public boolean ttsSpeak(String text, String lang, float rate, float pitch) {
            if (!ttsReady || text == null) return false;
            try {
                Locale loc = Locale.forLanguageTag(lang == null || lang.isEmpty() ? "en-IN" : lang);
                if (tts.isLanguageAvailable(loc) >= TextToSpeech.LANG_AVAILABLE) tts.setLanguage(loc);
                tts.setSpeechRate(rate > 0 ? rate : 1f); tts.setPitch(pitch > 0 ? pitch : 1f);
                String[] parts = text.split("(?<=[.!?\u0964])\\s+");
                for (int i = 0; i < parts.length; i++)
                    tts.speak(parts[i], i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, (i == parts.length - 1 ? "last" : "p") + i);
                return true;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void ttsStop() { try { if (tts != null) tts.stop(); } catch (Exception ignored) {} }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(() -> { if (speechRecognizer != null) try { speechRecognizer.stopListening(); } catch (Exception ignored) {} });
        }
    }

    @Override
    protected void onDestroy() {
        if (speechRecognizer != null) speechRecognizer.destroy();
        try { if (tts != null) tts.shutdown(); } catch (Exception ignored) {}
        try { unregisterReceiver(resultRx); } catch (Exception ignored) {}
        if (instance == this) instance = null;
        super.onDestroy();
    }
}
