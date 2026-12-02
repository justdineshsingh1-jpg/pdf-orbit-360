package com.jarvis.agent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** "Hey Jarvis" mode: keeps listening (screen on or off) while a notification is shown. */
public class HeyJarvisService extends Service {
    static final String CH = "jarvis_listen";
    static volatile boolean running = false;
    static volatile long pausedUntil = 0;
    static volatile boolean foreground = false;
    static String lang = "en-IN";
    static HeyJarvisService self;

    final Handler h = new Handler(Looper.getMainLooper());
    SpeechRecognizer sr;
    PowerManager.WakeLock wl;
    int errs = 0;
    boolean noOffline = false;
    AudioDeviceCallback devCb;
    boolean awaiting = false;
    long awaitUntil = 0;
    static final Pattern WAKE = Pattern.compile("(?i)^(.*?\\b)?(hey |hi |ok |okay |hello |o )?(jarvis|jarvish|jervis|jarvees|charvis|jaarvis|जार्विस|जारविस|জাৰ্ভিছ|জার্ভিস)\\b[,.!?\\s]*(.*)$");

    @Override public IBinder onBind(Intent i) { return null; }

    static void start(Context c, String language) {
        if (language != null && !language.isEmpty()) lang = language;
        Intent i = new Intent(c, HeyJarvisService.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }
    static void stop(Context c) { c.stopService(new Intent(c, HeyJarvisService.class)); }
    /** JS calls this when JARVIS finished answering, so listening resumes at once. */
    static void pauseFor(long ms) { pausedUntil = System.currentTimeMillis() + ms; HeyJarvisService s = self; if (s != null) s.h.post(() -> { s.killSr(); s.h.postDelayed(s::listen, Math.min(ms, 1000)); }); }
    /** Mic button while the service runs: use THIS recognizer (one mic owner = no "voice error 11"). */
    static boolean listenNow() { HeyJarvisService s = self; if (s == null || !running) return false; pausedUntil = 0; s.awaiting = true; s.awaitUntil = System.currentTimeMillis() + 9000; s.h.post(() -> { s.killSr(); s.h.removeCallbacksAndMessages(null); s.h.postDelayed(s::listen, 150); }); return true; }
    void killSr() { try { if (sr != null) { sr.cancel(); sr.destroy(); } } catch (Exception ignored) {} sr = null; }
    boolean online() { try { ConnectivityManager cm = getSystemService(ConnectivityManager.class); NetworkCapabilities c = cm.getNetworkCapabilities(cm.getActiveNetwork()); return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED); } catch (Exception e) { return true; } }
    static void resume() { pausedUntil = 0; HeyJarvisService s = self; if (s != null) { s.awaiting = true; s.awaitUntil = System.currentTimeMillis() + 9000; s.h.post(s::listenSoon); } }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        self = this;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(new NotificationChannel(CH, "Hey Jarvis listening", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Intent stopI = new Intent(this, HeyJarvisService.class).setAction("stop");
        PendingIntent stopP = PendingIntent.getService(this, 2, stopI, PendingIntent.FLAG_IMMUTABLE);
        if ("stop".equals(intent != null ? intent.getAction() : null)) {
            MainActivity a = MainActivity.instance;
            if (a != null) a.callJs("window.onHeyJarvisStopped&&window.onHeyJarvisStopped()");
            stopSelf(); return START_NOT_STICKY;
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        Notification n = b.setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("JARVIS is listening")
                .setContentText("Say \"Jarvis\" + command. Follow-ups need no wake word.").setOngoing(true).setContentIntent(open)
                .addAction(new Notification.Action.Builder(null, "Stop", stopP).build()).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        else startForeground(42, n);
        if (wl == null) {
            wl = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jarvis:listen");
            wl.acquire(6 * 60 * 60 * 1000L);
        }
        if (devCb == null && Build.VERSION.SDK_INT >= 23) { // headphones / Bluetooth plugged or unplugged: restart the mic cleanly
            devCb = new AudioDeviceCallback() {
                @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { restartMic(); }
                @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { restartMic(); }
            };
            try { ((AudioManager) getSystemService(AUDIO_SERVICE)).registerAudioDeviceCallback(devCb, h); } catch (Exception ignored) {}
        }
        if (!running) { running = true; listenSoon(); }
        return START_STICKY;
    }

    void restartMic() { if (!running) return; killSr(); h.removeCallbacksAndMessages(null); h.postDelayed(this::listen, 800); }

    void listenSoon() { h.removeCallbacks(this::listen); h.postDelayed(this::listen, 250); }

    void listen() {
        if (!running) return;
        long wait = pausedUntil - System.currentTimeMillis();
        if (wait > 0) { h.postDelayed(this::listen, Math.min(wait, 1000)); return; }
        if (sr == null) {
            if (!SpeechRecognizer.isRecognitionAvailable(this)) { say("Speech recognition is not available on this phone."); stopSelf(); return; }
            sr = SpeechRecognizer.createSpeechRecognizer(this);
            sr.setRecognitionListener(new RecognitionListener() {
                public void onReadyForSpeech(Bundle x) { ui(true); }
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float r) {}
                public void onBufferReceived(byte[] x) {}
                public void onEndOfSpeech() { ui(false); }
                public void onPartialResults(Bundle x) {}
                public void onEvent(int t, Bundle x) {}
                public void onError(int e) {
                    if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { say("Microphone permission is needed."); stopSelf(); return; }
                    ui(false);
                    boolean normal = e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || e == SpeechRecognizer.ERROR_NO_MATCH;
                    if (e == 12 || e == 13) noOffline = true;              // offline language pack missing: use online
                    if (normal) errs = 0; else errs = Math.min(errs + 1, 6);
                    if (!normal) killSr();                                  // 3 audio, 5 client, 8 busy, 11 disconnected: fresh recognizer
                    long d = normal ? 100 : Math.min(300L << errs, 8000L);
                    h.postDelayed(HeyJarvisService.this::listen, d);
                }
                public void onResults(Bundle r) {
                    errs = 0;
                    ArrayList<String> m = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    handle(m == null ? new ArrayList<>() : m);
                    listenSoon();
                }
            });
        }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
        if (!noOffline && !online()) i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        try { sr.startListening(i); } catch (Exception e) { h.postDelayed(this::listen, 1000); }
    }

    void handle(ArrayList<String> alts) {
        if (alts.isEmpty()) return;
        if (foreground) { // app on screen: no wake word needed
            Matcher fm = WAKE.matcher(alts.get(0).trim());
            String cmd = fm.matches() && fm.group(4) != null ? fm.group(4).trim() : alts.get(0).trim();
            if (!cmd.isEmpty()) dispatch(cmd); return;
        }
        if (awaiting && System.currentTimeMillis() < awaitUntil) { awaiting = false; dispatch(alts.get(0)); return; }
        awaiting = false;
        for (String t : alts) {
            Matcher mm = WAKE.matcher(t.trim());
            if (mm.matches()) {
                String cmd = mm.group(4) == null ? "" : mm.group(4).trim();
                if (cmd.isEmpty()) { awaiting = true; awaitUntil = System.currentTimeMillis() + 8000; say("Yes?"); pausedUntil = System.currentTimeMillis() + 900; }
                else dispatch(cmd);
                return;
            }
        }
    }

    void dispatch(String cmd) {
        MainActivity a = MainActivity.instance;
        if (a == null) { say("Please open JARVIS once, then I can help."); return; }
        pausedUntil = System.currentTimeMillis() + 45000; // resumed early by JS when the reply is spoken
        a.callJs("window.onBackgroundCommand&&window.onBackgroundCommand(" + JSONObject.quote(cmd) + ")");
    }

    void ui(boolean on) { if (!foreground) return; MainActivity a = MainActivity.instance; if (a != null) a.callJs("window.onBgListening&&window.onBgListening(" + on + ")"); }
    void say(String t) { MainActivity a = MainActivity.instance; if (a != null) a.nativeSay(t); }

    @Override public void onDestroy() {
        running = false; self = null; h.removeCallbacksAndMessages(null);
        try { if (sr != null) sr.destroy(); } catch (Exception ignored) {}
        try { if (devCb != null) ((AudioManager) getSystemService(AUDIO_SERVICE)).unregisterAudioDeviceCallback(devCb); } catch (Exception ignored) {}
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Exception ignored) {}
        super.onDestroy();
    }
}
