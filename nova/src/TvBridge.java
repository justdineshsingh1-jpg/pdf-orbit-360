package com.nova.agent;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.InetSocketAddress;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.security.interfaces.RSAPublicKey;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import org.json.JSONArray;
import org.json.JSONObject;

/** Android TV / Google TV remote (protocol v2): pairing on 6467, commands on 6466. */
public class TvBridge {
    static final String P12 = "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";
    final Activity act; final WebView web; final SharedPreferences sp;
    final ExecutorService ex = Executors.newSingleThreadExecutor();
    SSLContext ssl; X509Certificate myCert;
    SSLSocket pairSock; SSLSocket remSock; OutputStream remOut; volatile boolean remReady;
    final Object wlock = new Object();

    public TvBridge(Activity a, WebView w) { act = a; web = w; sp = a.getSharedPreferences("nova_tv", Context.MODE_PRIVATE); mp = a.getSharedPreferences("nova_models", Context.MODE_PRIVATE); INST = this; }

    // ---------- JS callbacks ----------
    void cb(final JSONObject o) {
        final String js = "window.onTv&&window.onTv(" + o.toString() + ")";
        web.post(new Runnable() { public void run() { try { web.evaluateJavascript(js, null); } catch (Throwable t) {} } });
    }
    void cb(String type, String msg) { try { JSONObject o = new JSONObject(); o.put("type", type); if (msg != null) o.put("msg", msg); cb(o); } catch (Exception e) {} }

    @JavascriptInterface public String status() {
        try { JSONObject o = new JSONObject(); o.put("host", sp.getString("host", "")); o.put("name", sp.getString("name", "")); o.put("paired", sp.getBoolean("paired", false)); o.put("connected", remReady); return o.toString(); } catch (Exception e) { return "{}"; }
    }
    @JavascriptInterface public void setHost(String host, String name) { sp.edit().putString("host", host).putString("name", name == null ? "" : name).apply(); closeRemote(); }
    @JavascriptInterface public void forget() { sp.edit().clear().apply(); closeRemote(); }

    // ---------- discovery ----------
    @JavascriptInterface public void discover() {
        ex.execute(new Runnable() { public void run() { doDiscover(); } });
    }
    int rejects = 0;
    /** TV IP changed? find it again on Wi-Fi by its saved name and update the host */
    boolean relocate() {
        try {
            JSONArray a = scan(); String want = sp.getString("name", ""), old = sp.getString("host", "");
            String pick = null;
            for (int i = 0; i < a.length(); i++) { JSONObject d = a.getJSONObject(i); if (want.length() > 0 && want.equals(d.optString("name"))) pick = d.optString("host"); }
            if (pick == null && a.length() == 1) pick = a.getJSONObject(0).optString("host");
            if (pick != null && pick.length() > 0 && !pick.equals(old)) { sp.edit().putString("host", pick).apply(); cb("info", "Found the TV at its new address " + pick); return true; }
        } catch (Throwable t) {}
        return false;
    }
    /** connect quietly in the background (called when Nova opens) */
    @JavascriptInterface public void warm() {
        ex.execute(new Runnable() { public void run() { if (!sp.getBoolean("paired", false)) return; if (!connect() && relocate()) connect(); if (remReady) cb("ready", "TV connected"); } });
    }
    void doDiscover() {
        try { JSONObject o = new JSONObject(); o.put("type", "found"); o.put("devices", scan()); cb(o); } catch (Exception e) {}
    }
    JSONArray scan() {
        final NsdManager nsd = (NsdManager) act.getSystemService(Context.NSD_SERVICE);
        final List<NsdServiceInfo> found = new ArrayList<NsdServiceInfo>();
        NsdManager.DiscoveryListener dl = new NsdManager.DiscoveryListener() {
            public void onStartDiscoveryFailed(String s, int e) { cb("error", "Discovery failed " + e); }
            public void onStopDiscoveryFailed(String s, int e) {}
            public void onDiscoveryStarted(String s) {}
            public void onDiscoveryStopped(String s) {}
            public void onServiceFound(NsdServiceInfo si) { synchronized (found) { found.add(si); } }
            public void onServiceLost(NsdServiceInfo si) {}
        };
        try { nsd.discoverServices("_androidtvremote2._tcp", NsdManager.PROTOCOL_DNS_SD, dl); } catch (Throwable t) { cb("error", "Discovery error: " + t.getMessage()); return new JSONArray(); }
        try { Thread.sleep(6000); } catch (InterruptedException e) {}
        try { nsd.stopServiceDiscovery(dl); } catch (Throwable t) {}
        JSONArray arr = new JSONArray();
        List<NsdServiceInfo> list; synchronized (found) { list = new ArrayList<NsdServiceInfo>(found); }
        for (NsdServiceInfo si : list) {
            final Object lock = new Object(); final String[] res = new String[1];
            try {
                nsd.resolveService(si, new NsdManager.ResolveListener() {
                    public void onResolveFailed(NsdServiceInfo s, int e) { synchronized (lock) { lock.notifyAll(); } }
                    public void onServiceResolved(NsdServiceInfo s) { res[0] = s.getHost() != null ? s.getHost().getHostAddress() : null; synchronized (lock) { lock.notifyAll(); } }
                });
                synchronized (lock) { if (res[0] == null) lock.wait(4000); }
            } catch (Throwable t) {}
            if (res[0] != null) { try { JSONObject d = new JSONObject(); d.put("name", si.getServiceName()); d.put("host", res[0]); arr.put(d); } catch (Exception e) {} }
        }
        return arr;
    }

    // ---------- TLS ----------
    SSLContext ssl() throws Exception {
        if (ssl != null) return ssl;
        KeyStore ks = KeyStore.getInstance("PKCS12");
        ks.load(new ByteArrayInputStream(Base64.decode(P12, Base64.DEFAULT)), "nova".toCharArray());
        String alias = ks.aliases().nextElement();
        myCert = (X509Certificate) ks.getCertificate(alias);
        KeyManagerFactory kmf = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        kmf.init(ks, "nova".toCharArray());
        TrustManager[] tm = new TrustManager[] { new X509TrustManager() {
            public void checkClientTrusted(X509Certificate[] c, String a) {}
            public void checkServerTrusted(X509Certificate[] c, String a) {}
            public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; } } };
        SSLContext c = SSLContext.getInstance("TLS"); c.init(kmf.getKeyManagers(), tm, null); ssl = c; return c;
    }
    SSLSocket open(String host, int port) throws Exception {
        SSLSocket s = (SSLSocket) ssl().getSocketFactory().createSocket();
        s.connect(new InetSocketAddress(host, port), 5000); s.setSoTimeout(0); s.startHandshake(); return s;
    }

    // ---------- protobuf helpers ----------
    static void varint(ByteArrayOutputStream o, long v) { while ((v & ~0x7FL) != 0) { o.write((int) ((v & 0x7F) | 0x80)); v >>>= 7; } o.write((int) v); }
    static void fInt(ByteArrayOutputStream o, int f, long v) { varint(o, (f << 3)); varint(o, v); }
    static void fBytes(ByteArrayOutputStream o, int f, byte[] b) { varint(o, (f << 3) | 2); varint(o, b.length); o.write(b, 0, b.length); }
    static void fStr(ByteArrayOutputStream o, int f, String s) { try { fBytes(o, f, s.getBytes("UTF-8")); } catch (Exception e) {} }
    static ByteArrayOutputStream pb() { return new ByteArrayOutputStream(); }
    static long readVarint(InputStream in) throws Exception { long r = 0; int sh = 0; while (true) { int b = in.read(); if (b < 0) throw new java.io.EOFException(); r |= (long) (b & 0x7F) << sh; if ((b & 0x80) == 0) return r; sh += 7; } }
    static byte[] readMsg(InputStream in) throws Exception { int n = (int) readVarint(in); byte[] b = new byte[n]; int o = 0; while (o < n) { int r = in.read(b, o, n - o); if (r < 0) throw new java.io.EOFException(); o += r; } return b; }
    static void writeMsg(OutputStream out, byte[] m) throws Exception { ByteArrayOutputStream o = pb(); varint(o, m.length); o.write(m, 0, m.length); out.write(o.toByteArray()); out.flush(); }
    /** returns map of top-level field -> value (Long for varint, byte[] for length-delimited); last wins */
    static java.util.HashMap<Integer, Object> parse(byte[] b) {
        java.util.HashMap<Integer, Object> m = new java.util.HashMap<Integer, Object>();
        try { ByteArrayInputStream in = new ByteArrayInputStream(b);
            while (in.available() > 0) { long tag = readVarint(in); int f = (int) (tag >>> 3), t = (int) (tag & 7);
                if (t == 0) m.put(f, readVarint(in));
                else if (t == 2) { int n = (int) readVarint(in); byte[] v = new byte[n]; in.read(v, 0, n); m.put(f, v); }
                else if (t == 5) { in.skip(4); } else if (t == 1) { in.skip(8); } else break; }
        } catch (Exception e) {}
        return m;
    }

    // ---------- pairing (port 6467) ----------
    byte[] outer(int field, byte[] inner) { ByteArrayOutputStream o = pb(); fInt(o, 1, 2); fInt(o, 2, 200); fBytes(o, field, inner); return o.toByteArray(); }
    int status(byte[] m) { Object s = parse(m).get(2); return s == null ? 200 : (int) (long) (Long) s; }

    @JavascriptInterface public void pairStart(final String host) {
        ex.execute(new Runnable() { public void run() {
            try {
                if (host != null && host.length() > 0) sp.edit().putString("host", host).apply();
                String h = sp.getString("host", ""); if (h.length() == 0) { cb("error", "No TV selected"); return; }
                closeRemote(); try { if (pairSock != null) pairSock.close(); } catch (Exception e) {}
                pairSock = open(h, 6467); InputStream in = pairSock.getInputStream(); OutputStream out = pairSock.getOutputStream();
                ByteArrayOutputStream pr = pb(); fStr(pr, 1, "atvremote"); fStr(pr, 2, "Nova");
                writeMsg(out, outer(10, pr.toByteArray())); byte[] r = readMsg(in); if (status(r) != 200) { cb("error", "TV refused pairing (" + status(r) + ")"); return; }
                ByteArrayOutputStream enc = pb(); fInt(enc, 1, 3); fInt(enc, 2, 6);
                ByteArrayOutputStream opt = pb(); fBytes(opt, 1, enc.toByteArray()); fInt(opt, 3, 1);
                writeMsg(out, outer(20, opt.toByteArray())); r = readMsg(in); if (status(r) != 200) { cb("error", "TV options error (" + status(r) + ")"); return; }
                ByteArrayOutputStream cfg = pb(); fBytes(cfg, 1, enc.toByteArray()); fInt(cfg, 2, 1);
                writeMsg(out, outer(30, cfg.toByteArray())); r = readMsg(in); if (status(r) != 200) { cb("error", "TV configuration error (" + status(r) + ")"); return; }
                cb("code_needed", "Enter the 6-character code shown on the TV");
            } catch (Throwable t) { cb("error", "Can't reach the TV: " + t.getMessage()); }
        } });
    }
    static byte[] hexBytes(String hx) { if (hx.length() % 2 == 1) hx = "0" + hx; byte[] b = new byte[hx.length() / 2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(hx.substring(2 * i, 2 * i + 2), 16); return b; }
    @JavascriptInterface public void pairCode(final String codeIn) {
        ex.execute(new Runnable() { public void run() {
            try {
                String code = codeIn == null ? "" : codeIn.replaceAll("[^0-9A-Fa-f]", "").toUpperCase();
                if (code.length() != 6) { cb("error", "The code must be 6 characters"); return; }
                if (pairSock == null) { cb("error", "Start pairing first"); return; }
                X509Certificate srv = (X509Certificate) pairSock.getSession().getPeerCertificates()[0];
                RSAPublicKey cp = (RSAPublicKey) myCert.getPublicKey(), spk = (RSAPublicKey) srv.getPublicKey();
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                md.update(hexBytes(cp.getModulus().toString(16))); md.update(hexBytes(cp.getPublicExponent().toString(16)));
                md.update(hexBytes(spk.getModulus().toString(16))); md.update(hexBytes(spk.getPublicExponent().toString(16)));
                md.update(hexBytes(code.substring(2)));
                byte[] hash = md.digest();
                if ((hash[0] & 0xFF) != Integer.parseInt(code.substring(0, 2), 16)) { cb("error", "Wrong code – check the TV and try again"); return; }
                ByteArrayOutputStream sec = pb(); fBytes(sec, 1, hash);
                writeMsg(pairSock.getOutputStream(), outer(40, sec.toByteArray()));
                byte[] r = readMsg(pairSock.getInputStream());
                try { pairSock.close(); } catch (Exception e) {} pairSock = null;
                if (status(r) != 200) { cb("error", "TV rejected the code (" + status(r) + ")"); return; }
                sp.edit().putBoolean("paired", true).apply();
                cb("paired", "Paired with the TV");
                connect();
            } catch (Throwable t) { cb("error", "Pairing failed: " + t.getMessage()); }
        } });
    }

    // ---------- remote (port 6466) ----------
    volatile int feat = 611; volatile long activeAt = 0, lastErr = 0; volatile String lastErrWhat = ""; volatile boolean quietErr = false;
    void closeRemote() { remReady = false; activeAt = 0; try { if (remSock != null) remSock.close(); } catch (Exception e) {} remSock = null; remOut = null; }
    void send(byte[] m) throws Exception { synchronized (wlock) { writeMsg(remOut, m); } }
    boolean connect() {
        if (remReady && remSock != null && !remSock.isClosed()) return true;
        String h = sp.getString("host", ""); if (h.length() == 0 || !sp.getBoolean("paired", false)) return false;
        try {
            closeRemote(); final SSLSocket s = open(h, 6466); remSock = s; remOut = s.getOutputStream(); final InputStream in = s.getInputStream();
            final Object ready = new Object();
            Thread t = new Thread(new Runnable() { public void run() {
                try { while (true) { byte[] m = readMsg(in); java.util.HashMap<Integer, Object> f = parse(m);
                    if (f.containsKey(1)) { Object tc = parse((byte[]) f.get(1)).get(1); long tvf = tc instanceof Long ? (Long) tc : 622; feat = (int) (tvf & 611L); if (feat == 0) feat = 611 & 622;
                        ByteArrayOutputStream di = pb(); fInt(di, 3, 1); fStr(di, 4, "1"); fStr(di, 5, "atvremote"); fStr(di, 6, "1.0.0");
                        ByteArrayOutputStream rc = pb(); fInt(rc, 1, feat); fBytes(rc, 2, di.toByteArray()); ByteArrayOutputStream o = pb(); fBytes(o, 1, rc.toByteArray()); send(o.toByteArray()); }
                    else if (f.containsKey(2)) { ByteArrayOutputStream sa = pb(); fInt(sa, 1, feat); ByteArrayOutputStream o = pb(); fBytes(o, 2, sa.toByteArray()); send(o.toByteArray()); activeAt = System.currentTimeMillis(); }
                    else if (f.containsKey(40)) { remReady = true; synchronized (ready) { ready.notifyAll(); } }
                    else if (f.containsKey(8)) { Object v = parse((byte[]) f.get(8)).get(1); ByteArrayOutputStream pr = pb(); if (v != null) fInt(pr, 1, (Long) v); ByteArrayOutputStream o = pb(); fBytes(o, 9, pr.toByteArray()); send(o.toByteArray()); }
                    else if (f.containsKey(20)) { try { Object ai = parse((byte[]) f.get(20)).get(1); if (ai instanceof byte[]) { Object pk = parse((byte[]) ai).get(12); if (pk instanceof byte[]) { String pkg = new String((byte[]) pk, "UTF-8"); if (pkg.length() > 2) { java.util.Set<String> st = new java.util.HashSet<String>(sp.getStringSet("seen", new java.util.HashSet<String>())); if (st.add(pkg)) sp.edit().putStringSet("seen", st).apply(); sp.edit().putString("current", pkg).apply(); } } } } catch (Throwable x) {} }
                    else if (f.containsKey(3)) { String w = "command"; try { Object inner = parse((byte[]) f.get(3)).get(2); if (inner instanceof byte[]) { java.util.HashMap<Integer, Object> im = parse((byte[]) inner); if (im.containsKey(90)) w = "app link"; else if (im.containsKey(10)) w = "key"; else if (im.containsKey(1)) w = "setup"; else if (!im.isEmpty()) w = "msg " + im.keySet(); } } catch (Throwable x) {} lastErr = System.currentTimeMillis(); lastErrWhat = w; if (!quietErr) cb("error", "TV rejected the " + w); }
                } } catch (Throwable e) { remReady = false; synchronized (ready) { ready.notifyAll(); } }
            } }); t.setDaemon(true); t.start();
            long t0 = System.currentTimeMillis();
            while (!remReady && System.currentTimeMillis() - t0 < 8000) { synchronized (ready) { ready.wait(300); } if (!remReady && activeAt > 0 && System.currentTimeMillis() - activeAt > 2500) remReady = true; if (remSock == null || s.isClosed()) break; }
            if (!remReady) { closeRemote(); return false; }
            Thread.sleep(300);
            return true;
        } catch (Throwable e) {
            String msg = String.valueOf(e.getMessage());
            // never wipe the pairing on a network error; only a TV that really rejects our certificate needs pairing again
            if (msg.contains("certificate_unknown") || msg.contains("bad_certificate") || msg.contains("unknown_ca")) { rejects++; if (rejects >= 3) { sp.edit().putBoolean("paired", false).apply(); rejects = 0; cb("error", "The TV forgot Nova – pair again"); } }
            return false;
        }
    }
    void run(final String what, final Runner r) {
        ex.execute(new Runnable() { public void run() {
            if (!sp.getBoolean("paired", false)) { cb("need_pair", "TV not paired yet"); return; }
            for (int i = 0; i < 2; i++) {
                if (!connect()) { if (i == 0 && relocate()) continue; if (i == 1) cb("error", "Can't reach the TV – is it on and on the same Wi-Fi?"); continue; }
                try { r.go(); cb("ok", what); return; } catch (Throwable e) { closeRemote(); if (i == 1) cb("error", "TV command failed: " + e.getMessage()); }
            }
        } });
    }
    interface Runner { void go() throws Exception; }

    @JavascriptInterface public void key(final int code) {
        run("key " + code, new Runner() { public void go() throws Exception {
            ByteArrayOutputStream k = pb(); fInt(k, 1, code); fInt(k, 2, 3); ByteArrayOutputStream o = pb(); fBytes(o, 10, k.toByteArray()); send(o.toByteArray()); } });
    }
    @JavascriptInterface public void keys(final String csv) {
        run("keys " + csv, new Runner() { public void go() throws Exception {
            for (String p : csv.split(",")) { p = p.trim(); if (p.length() == 0) continue; int code = Integer.parseInt(p);
                ByteArrayOutputStream k = pb(); fInt(k, 1, code); fInt(k, 2, 3); ByteArrayOutputStream o = pb(); fBytes(o, 10, k.toByteArray()); send(o.toByteArray()); Thread.sleep(250); } } });
    }
    @JavascriptInterface public String ver() { return "5"; }
    // ---------- TV apps Nova has seen on the TV ----------
    @JavascriptInterface public String tvApps() { try { JSONArray a = new JSONArray(); for (String x : sp.getStringSet("seen", new java.util.HashSet<String>())) a.put(x); JSONObject o = new JSONObject(); o.put("seen", a); o.put("current", sp.getString("current", "")); return o.toString(); } catch (Exception e) { return "{}"; } }

    // ---------- phone helpers (v1.5.4) ----------
    android.media.AudioManager am() { return (android.media.AudioManager) act.getSystemService(Context.AUDIO_SERVICE); }
    @JavascriptInterface public boolean musicActive() { try { return am().isMusicActive(); } catch (Throwable t) { return false; } }
    @JavascriptInterface public boolean btAudio() { try { for (android.media.AudioDeviceInfo d : am().getDevices(android.media.AudioManager.GET_DEVICES_OUTPUTS)) { int t = d.getType(); if (t == android.media.AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == 26 || t == 27) return true; } } catch (Throwable t) {} return false; }
    @JavascriptInterface public String audioMode() { try { return String.valueOf(am().getMode()); } catch (Throwable t) { return "?"; } }
    @JavascriptInterface public void audioReset() { try { android.media.AudioManager m = am(); if (android.os.Build.VERSION.SDK_INT >= 31) { try { m.clearCommunicationDevice(); } catch (Throwable t) {} } try { m.stopBluetoothSco(); m.setBluetoothScoOn(false); } catch (Throwable t) {} try { m.setSpeakerphoneOn(false); } catch (Throwable t) {} m.setMode(android.media.AudioManager.MODE_NORMAL); } catch (Throwable t) {} }
    @JavascriptInterface public boolean canOverlay() { try { return android.os.Build.VERSION.SDK_INT < 23 || android.provider.Settings.canDrawOverlays(act); } catch (Throwable t) { return false; } }
    @JavascriptInterface public void askOverlay() { try { android.content.Intent i = new android.content.Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + act.getPackageName())); i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK); act.startActivity(i); } catch (Throwable t) {} }
    static String norm(String x) { return x == null ? "" : x.toLowerCase().replaceAll("[^a-z0-9]", ""); }
    static int lev(String a, String b) { int[] p = new int[b.length() + 1], c = new int[b.length() + 1]; for (int j = 0; j <= b.length(); j++) p[j] = j; for (int i = 1; i <= a.length(); i++) { c[0] = i; for (int j = 1; j <= b.length(); j++) c[j] = Math.min(Math.min(c[j - 1] + 1, p[j] + 1), p[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1)); int[] t = p; p = c; c = t; } return p[b.length()]; }
    /** fuzzy-launch an installed phone app by spoken name; returns "label|package" or "" */
    @JavascriptInterface public String launchApp(String name) {
        try {
            String q = norm(name); if (q.length() == 0) return "";
            android.content.pm.PackageManager pm = act.getPackageManager();
            android.content.Intent mi = new android.content.Intent(android.content.Intent.ACTION_MAIN); mi.addCategory(android.content.Intent.CATEGORY_LAUNCHER);
            String best = null, bestLabel = null; int bs = 0;
            for (android.content.pm.ResolveInfo ri : pm.queryIntentActivities(mi, 0)) {
                String lab = String.valueOf(ri.loadLabel(pm)); String l = norm(lab); String pk = ri.activityInfo.packageName; String pn = norm(pk);
                if (pk.equals(act.getPackageName())) continue;
                int sc = 0;
                if (l.equals(q)) sc = 100; else if (l.startsWith(q) || q.startsWith(l) && l.length() >= 3) sc = 80; else if (l.contains(q) || (q.contains(l) && l.length() >= 4)) sc = 60; else if (pn.contains(q) && q.length() >= 4) sc = 50;
                else if (q.length() >= 4 && lev(l, q) <= Math.max(1, q.length() / 4)) sc = 40;
                if (sc > bs) { bs = sc; best = pk; bestLabel = lab; }
            }
            if (best == null) return "";
            android.content.Intent li = pm.getLaunchIntentForPackage(best); if (li == null) return "";
            li.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK); act.startActivity(li);
            return bestLabel + "|" + best;
        } catch (Throwable t) { return ""; }
    }
    @JavascriptInterface public boolean viewUrl(String url) { try { android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)); i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK); act.startActivity(i); return true; } catch (Throwable t) { return false; } }

    /** link may hold several alternatives separated by newlines; each is tried until the TV accepts one */
    @JavascriptInterface public void openLink(final String links) {
        ex.execute(new Runnable() { public void run() {
            if (!sp.getBoolean("paired", false)) { cb("need_pair", "TV not paired yet"); return; }
            String[] alts = links.split("\n"); String fail = "";
            quietErr = true;
            try {
                for (String l : alts) { l = l.trim(); if (l.length() == 0) continue;
                    boolean sent = false;
                    for (int i = 0; i < 2 && !sent; i++) { if (!connect()) continue; try { long t = System.currentTimeMillis();
                        ByteArrayOutputStream a = pb(); fStr(a, 1, l); ByteArrayOutputStream o = pb(); fBytes(o, 90, a.toByteArray()); send(o.toByteArray()); sent = true;
                        Thread.sleep(1800); if (lastErr >= t) { fail = "TV rejected " + l; sent = false; break; }
                        cb("ok", "link " + l); return; } catch (Throwable e) { closeRemote(); fail = "TV command failed: " + e.getMessage(); } }
                    if (!sent && fail.length() == 0) fail = "Can't reach the TV – is it on and on the same Wi-Fi?";
                }
            } finally { quietErr = false; }
            cb("error", fail.length() > 0 ? fail : "TV couldn't open that");
        } });
    }
    // =====================================================================================================
    // v1.6.0: Nova Models folder (Storage Access Framework), native model downloader, model server for the
    // WebView (<origin>/…/nova-models/<file>, Range → 206), file save to Downloads, streaming TTS queue,
    // TTS to WAV file (audio notes). Everything below is new; the TV code above is unchanged.
    // =====================================================================================================
    static volatile TvBridge INST;
    static final int REQ_TREE = 0x4e01, REQ_IMPORT = 0x4e02;
    static final String HOST = "justdineshsingh1-jpg.github.io";
    final SharedPreferences mp;
    final ExecutorService dx = Executors.newSingleThreadExecutor();
    volatile boolean dlCancel;
    final java.util.Map<String, String[]> docCache = new java.util.concurrent.ConcurrentHashMap<String, String[]>(); // name -> {docUri, size}

    void mcb(final JSONObject o) {
        final String js = "window.onNovaModel&&window.onNovaModel(" + o.toString() + ")";
        web.post(new Runnable() { public void run() { try { web.evaluateJavascript(js, null); } catch (Throwable t) {} } });
    }
    void mev(String type, String file, String msg) { try { JSONObject o = new JSONObject(); o.put("type", type); if (file != null) o.put("file", file); if (msg != null) o.put("msg", msg); mcb(o); } catch (Exception e) {} }
    android.content.ContentResolver cr() { return act.getContentResolver(); }

    android.net.Uri tree() {
        String s = mp.getString("tree", null); if (s == null) return null;
        android.net.Uri u = android.net.Uri.parse(s);
        try { for (android.content.UriPermission p : cr().getPersistedUriPermissions()) if (p.getUri().equals(u) && p.isReadPermission() && p.isWritePermission()) return u; } catch (Throwable t) {}
        return null;
    }
    android.net.Uri rootDoc(android.net.Uri t) { return android.provider.DocumentsContract.buildDocumentUriUsingTree(t, android.provider.DocumentsContract.getTreeDocumentId(t)); }
    // children of the folder: {docUri, name, size}
    List<String[]> kids(android.net.Uri t) {
        List<String[]> out = new ArrayList<String[]>(); if (t == null) return out;
        android.database.Cursor c = null;
        try {
            android.net.Uri k = android.provider.DocumentsContract.buildChildDocumentsUriUsingTree(t, android.provider.DocumentsContract.getTreeDocumentId(t));
            c = cr().query(k, new String[]{ android.provider.DocumentsContract.Document.COLUMN_DOCUMENT_ID, android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME, android.provider.DocumentsContract.Document.COLUMN_SIZE, android.provider.DocumentsContract.Document.COLUMN_MIME_TYPE }, null, null, null);
            while (c != null && c.moveToNext()) {
                if (android.provider.DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(3))) continue;
                out.add(new String[]{ android.provider.DocumentsContract.buildDocumentUriUsingTree(t, c.getString(0)).toString(), c.getString(1), String.valueOf(c.isNull(2) ? 0 : c.getLong(2)) });
            }
        } catch (Throwable e) {} finally { if (c != null) c.close(); }
        docCache.clear(); for (String[] r : out) docCache.put(r[1], new String[]{ r[0], r[2] });
        return out;
    }
    String[] find(String name, boolean fresh) { String[] r = fresh ? null : docCache.get(name); if (r != null) return r; kids(tree()); return docCache.get(name); }
    long docSize(android.net.Uri d) { android.database.Cursor c = null; try { c = cr().query(d, new String[]{ android.provider.DocumentsContract.Document.COLUMN_SIZE }, null, null, null); if (c != null && c.moveToFirst()) return c.getLong(0); } catch (Throwable t) {} finally { if (c != null) c.close(); } return 0; }
    String docName(android.net.Uri d) { android.database.Cursor c = null; try { c = cr().query(d, new String[]{ android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null); if (c != null && c.moveToFirst()) return c.getString(0); } catch (Throwable t) {} finally { if (c != null) c.close(); } return null; }
    static boolean okName(String n) { return n != null && n.length() > 0 && n.length() < 200 && n.indexOf('/') < 0 && n.indexOf('\\') < 0 && !n.startsWith("."); }

    @JavascriptInterface public String modelsFolder() {
        try { JSONObject o = new JSONObject(); android.net.Uri t = tree(); o.put("ok", t != null);
            if (t != null) { o.put("name", docName(rootDoc(t))); o.put("uri", t.toString()); } else if (mp.getString("tree", null) != null) o.put("lost", true);
            return o.toString(); } catch (Exception e) { return "{\"ok\":false}"; }
    }
    @JavascriptInterface public void pickModelsFolder() {
        act.runOnUiThread(new Runnable() { public void run() { try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT_TREE);
            i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION | android.content.Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | android.content.Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            String old = mp.getString("tree", null);
            if (old != null && android.os.Build.VERSION.SDK_INT >= 26) i.putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI, rootDoc(android.net.Uri.parse(old)));
            act.startActivityForResult(i, REQ_TREE);
        } catch (Throwable e) { mev("error", null, "Can't open the folder picker: " + e.getMessage()); } } });
    }
    @JavascriptInterface public String listModels() {
        try { JSONObject o = new JSONObject(); android.net.Uri t = tree(); o.put("ok", t != null); JSONArray a = new JSONArray();
            if (t != null) for (String[] r : kids(t)) { String n = r[1]; if (n == null) continue; String lo = n.toLowerCase(java.util.Locale.ROOT);
                boolean part = lo.endsWith(".part"); String base = part ? lo.substring(0, lo.length() - 5) : lo;
                if (!(base.endsWith(".gguf") || base.endsWith(".litertlm"))) continue;
                JSONObject m = new JSONObject(); m.put("name", n); m.put("size", Long.parseLong(r[2])); m.put("part", part); a.put(m); }
            o.put("models", a); return o.toString(); } catch (Exception e) { return "{\"ok\":false}"; }
    }
    @JavascriptInterface public boolean deleteModel(String name) {
        try { if (!okName(name)) return false; String[] r = find(name, true); if (r == null) return false;
            boolean ok = android.provider.DocumentsContract.deleteDocument(cr(), android.net.Uri.parse(r[0])); docCache.remove(name); return ok; } catch (Throwable e) { return false; }
    }
    @JavascriptInterface public void modelCancel() { dlCancel = true; }
    @JavascriptInterface public boolean modelDownload(final String url, final String name) {
        if (!okName(name) || url == null || !url.startsWith("https://")) return false;
        if (tree() == null) return false;
        dlCancel = false;
        dx.execute(new Runnable() { public void run() { doDownload(url, name); } });
        return true;
    }
    void progress(String type, String file, long got, long total) { try { JSONObject o = new JSONObject(); o.put("type", type); o.put("file", file); o.put("got", got); o.put("total", total); mcb(o); } catch (Exception e) {} }
    void doDownload(String url, String name) {
        android.os.PowerManager.WakeLock wl = null;
        try {
            try { wl = ((android.os.PowerManager) act.getSystemService(Context.POWER_SERVICE)).newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "nova:model"); wl.acquire(3 * 3600 * 1000L); } catch (Throwable t) { wl = null; }
            android.net.Uri t = tree(); if (t == null) { mev("error", name, "Choose your Nova Models folder first."); return; }
            String[] fin = find(name, true);
            if (fin != null && Long.parseLong(fin[1]) > 1000000) { JSONObject o = new JSONObject(); o.put("type", "done"); o.put("file", name); o.put("size", Long.parseLong(fin[1])); o.put("already", true); mcb(o); return; }
            String pn = name + ".part"; String[] pr = find(pn, false); android.net.Uri part;
            if (pr != null) part = android.net.Uri.parse(pr[0]);
            else { part = android.provider.DocumentsContract.createDocument(cr(), rootDoc(t), "application/octet-stream", pn); if (part == null) { mev("error", name, "Couldn't create a file in the folder."); return; } }
            long have = docSize(part);
            java.net.HttpURLConnection con = null; java.io.InputStream in = null;
            int redirects = 0; String u = url;
            while (true) {
                con = (java.net.HttpURLConnection) new java.net.URL(u).openConnection();
                con.setInstanceFollowRedirects(false); con.setConnectTimeout(20000); con.setReadTimeout(60000);
                con.setRequestProperty("User-Agent", "Nova/1.6.0 (Android)");
                if (have > 0) con.setRequestProperty("Range", "bytes=" + have + "-");
                int code = con.getResponseCode();
                if (code >= 300 && code < 400 && redirects++ < 8) { String loc = con.getHeaderField("Location"); con.disconnect(); if (loc == null) break; u = new java.net.URL(new java.net.URL(u), loc).toString(); continue; }
                break;
            }
            int code = con.getResponseCode();
            if (code == 416 && have > 0) { have = 0; con.disconnect(); con = (java.net.HttpURLConnection) new java.net.URL(u).openConnection(); con.setConnectTimeout(20000); con.setReadTimeout(60000); code = con.getResponseCode(); }
            if (code >= 400) { mev("error", name, "Download failed: HTTP " + code); con.disconnect(); return; }
            if (have > 0 && code != 206) have = 0;
            long len = con.getContentLengthLong(); long total = len > 0 ? have + len : 0;
            in = con.getInputStream();
            android.os.ParcelFileDescriptor pfd = cr().openFileDescriptor(part, "rw");
            java.io.FileOutputStream fos = new java.io.FileOutputStream(pfd.getFileDescriptor());
            java.nio.channels.FileChannel ch = fos.getChannel();
            if (have == 0) ch.truncate(0); ch.position(have);
            byte[] buf = new byte[1 << 18]; long got = have; long last = 0; int n;
            try {
                while ((n = in.read(buf)) > 0) {
                    ch.write(java.nio.ByteBuffer.wrap(buf, 0, n)); got += n;
                    long now = System.currentTimeMillis(); if (now - last > 700) { last = now; progress("progress", name, got, total); }
                    if (dlCancel) break;
                }
                try { fos.getFD().sync(); } catch (Throwable e) {}
            } finally { try { fos.close(); } catch (Throwable e) {} try { pfd.close(); } catch (Throwable e) {} try { in.close(); } catch (Throwable e) {} con.disconnect(); }
            progress("progress", name, got, total);
            if (dlCancel) { mev("error", name, "Download paused – tap Download again to continue."); return; }
            if (total > 0 && got < total) { mev("error", name, "Download stopped at " + (got * 100 / total) + "% – tap Download again to continue."); return; }
            if (fin != null) { try { android.provider.DocumentsContract.deleteDocument(cr(), android.net.Uri.parse(fin[0])); } catch (Throwable e) {} }
            android.net.Uri done = android.provider.DocumentsContract.renameDocument(cr(), part, name);
            if (done == null) { mev("error", name, "Downloaded, but couldn't rename " + pn + " to " + name + "."); return; }
            String real = docName(done); kids(t);
            JSONObject o = new JSONObject(); o.put("type", "done"); o.put("file", real != null ? real : name); o.put("size", got); mcb(o);
        } catch (Throwable e) { mev("error", name, "Download failed: " + e.getMessage() + " – tap Download again to continue."); }
        finally { try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable t) {} }
    }
    @JavascriptInterface public void importModel() {
        act.runOnUiThread(new Runnable() { public void run() { try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(android.content.Intent.CATEGORY_OPENABLE); i.setType("*/*");
            act.startActivityForResult(i, REQ_IMPORT);
        } catch (Throwable e) { mev("error", null, "Can't open the file picker: " + e.getMessage()); } } });
    }
    void doImport(final android.net.Uri src) {
        dx.execute(new Runnable() { public void run() {
            String name = docName(src); if (name == null) name = "model.gguf";
            try {
                android.net.Uri t = tree(); if (t == null) { mev("error", name, "Choose your Nova Models folder first."); return; }
                if (!name.toLowerCase(java.util.Locale.ROOT).endsWith(".gguf")) { mev("error", name, "Pick a .gguf model file."); return; }
                String[] have = find(name, true); long size = docSize(src);
                if (have != null && Long.parseLong(have[1]) == size && size > 0) { JSONObject o = new JSONObject(); o.put("type", "done"); o.put("file", name); o.put("size", size); o.put("already", true); mcb(o); return; }
                android.net.Uri part = android.provider.DocumentsContract.createDocument(cr(), rootDoc(t), "application/octet-stream", name + ".part");
                java.io.InputStream in = cr().openInputStream(src); java.io.OutputStream out = cr().openOutputStream(part, "w");
                byte[] buf = new byte[1 << 18]; long got = 0, last = 0; int n;
                try { while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); got += n; long now = System.currentTimeMillis(); if (now - last > 700) { last = now; progress("progress", name, got, size); } } }
                finally { try { out.close(); } catch (Throwable e) {} try { in.close(); } catch (Throwable e) {} }
                if (have != null) { try { android.provider.DocumentsContract.deleteDocument(cr(), android.net.Uri.parse(have[0])); } catch (Throwable e) {} }
                android.net.Uri d = android.provider.DocumentsContract.renameDocument(cr(), part, name); kids(t);
                JSONObject o = new JSONObject(); o.put("type", d != null ? "done" : "error"); o.put("file", name); o.put("size", got); if (d == null) o.put("msg", "Copied, but couldn't rename the file."); mcb(o);
            } catch (Throwable e) { mev("error", name, "Import failed: " + e.getMessage()); }
        } });
    }
    // called first from MainActivity.onActivityResult (smali patch in build.sh)
    public static boolean onResult(int req, int res, android.content.Intent data) {
        TvBridge b = INST; if (b == null) return false;
        if (req == REQ_TREE) {
            try { if (res == Activity.RESULT_OK && data != null && data.getData() != null) {
                    android.net.Uri u = data.getData();
                    b.cr().takePersistableUriPermission(u, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    String old = b.mp.getString("tree", null);
                    if (old != null && !old.equals(u.toString())) { try { b.cr().releasePersistableUriPermission(android.net.Uri.parse(old), android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Throwable e) {} }
                    b.mp.edit().putString("tree", u.toString()).apply(); b.docCache.clear();
                    JSONObject o = new JSONObject(); o.put("type", "folder"); o.put("ok", true); o.put("name", b.docName(b.rootDoc(u))); b.mcb(o);
                } else { JSONObject o = new JSONObject(); o.put("type", "folder"); o.put("ok", b.tree() != null); o.put("cancelled", true); b.mcb(o); }
            } catch (Throwable e) { b.mev("error", null, "Couldn't use that folder: " + e.getMessage()); }
            return true;
        }
        if (req == REQ_IMPORT) { if (res == Activity.RESULT_OK && data != null && data.getData() != null) b.doImport(data.getData()); else b.mev("error", null, "No file picked."); return true; }
        return false;
    }

    // ---------- serve models (and TTS files) to the WebView; called first from both shouldInterceptRequest (smali patch) ----------
    public static android.webkit.WebResourceResponse intercept(android.webkit.WebResourceRequest req) {
        TvBridge b = INST; if (b == null || req == null) return null;
        try {
            android.net.Uri u = req.getUrl(); if (u == null || !HOST.equals(u.getHost())) return null;
            String p = u.getPath(); if (p == null) return null;
            int i = p.indexOf("/nova-models/"); if (i >= 0) return b.serveModel(p.substring(i + 13), req);
            i = p.indexOf("/nova-tts/"); if (i >= 0) return b.serveTts(p.substring(i + 10));
        } catch (Throwable e) {}
        return null;
    }
    static java.util.Map<String, String> hdrs(String type) { java.util.Map<String, String> h = new java.util.HashMap<String, String>(); h.put("Access-Control-Allow-Origin", "*"); h.put("Cache-Control", "no-store"); h.put("Accept-Ranges", "bytes"); h.put("Content-Type", type); return h; }
    static android.webkit.WebResourceResponse status(int code, String reason) { android.webkit.WebResourceResponse r = new android.webkit.WebResourceResponse("text/plain", "utf-8", code, reason, hdrs("text/plain"), new ByteArrayInputStream(new byte[0])); return r; }
    // InputStream over part of a file descriptor; closes the descriptor when WebView is done
    static class SliceStream extends InputStream {
        final android.os.ParcelFileDescriptor pfd; final java.io.FileInputStream in; long left;
        SliceStream(android.os.ParcelFileDescriptor p, long start, long len) throws java.io.IOException { pfd = p; in = new java.io.FileInputStream(p.getFileDescriptor()); in.getChannel().position(start); left = len; }
        public int read() throws java.io.IOException { if (left <= 0) return -1; int c = in.read(); if (c >= 0) left--; return c; }
        public int read(byte[] b, int o, int n) throws java.io.IOException { if (left <= 0) return -1; int r = in.read(b, o, (int) Math.min(n, left)); if (r > 0) left -= r; return r; }
        public int available() { return (int) Math.min(Integer.MAX_VALUE, left); }
        public void close() throws java.io.IOException { try { in.close(); } finally { pfd.close(); } }
    }
    android.webkit.WebResourceResponse serveModel(String enc, android.webkit.WebResourceRequest req) throws Exception {
        String name = android.net.Uri.decode(enc); if (!okName(name)) return status(400, "Bad Request");
        String[] r = find(name, false); if (r == null) return status(404, "Not Found");
        android.net.Uri d = android.net.Uri.parse(r[0]); long size = docSize(d); if (size <= 0) size = Long.parseLong(r[1]);
        String range = null; java.util.Map<String, String> rh = req.getRequestHeaders();
        if (rh != null) for (java.util.Map.Entry<String, String> e : rh.entrySet()) if ("range".equalsIgnoreCase(e.getKey())) range = e.getValue();
        long a = 0, z = size - 1; boolean part = false;
        if (range != null) { java.util.regex.Matcher m = java.util.regex.Pattern.compile("bytes=(\\d*)-(\\d*)").matcher(range.trim());
            if (m.find()) { String s1 = m.group(1), s2 = m.group(2);
                if (s1.length() > 0) { a = Long.parseLong(s1); if (s2.length() > 0) z = Math.min(size - 1, Long.parseLong(s2)); }
                else if (s2.length() > 0) { a = Math.max(0, size - Long.parseLong(s2)); }
                part = true; } }
        java.util.Map<String, String> h = hdrs("application/octet-stream");
        if (part && (a >= size || a > z)) { h.put("Content-Range", "bytes */" + size); return new android.webkit.WebResourceResponse("application/octet-stream", null, 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0])); }
        long len = z - a + 1; h.put("Content-Length", String.valueOf(len));
        if (part) h.put("Content-Range", "bytes " + a + "-" + z + "/" + size);
        InputStream body = "HEAD".equalsIgnoreCase(req.getMethod()) ? new ByteArrayInputStream(new byte[0]) : new SliceStream(cr().openFileDescriptor(d, "r"), a, len);
        return new android.webkit.WebResourceResponse("application/octet-stream", null, part ? 206 : 200, part ? "Partial Content" : "OK", h, body);
    }
    java.io.File ttsDir() { java.io.File f = new java.io.File(act.getCacheDir(), "nova-tts"); f.mkdirs(); return f; }
    android.webkit.WebResourceResponse serveTts(String file) throws Exception {
        if (!file.matches("[A-Za-z0-9_-]{1,40}\\.wav")) return status(400, "Bad Request");
        java.io.File f = new java.io.File(ttsDir(), file); if (!f.exists()) return status(404, "Not Found");
        java.util.Map<String, String> h = hdrs("audio/wav"); h.put("Content-Length", String.valueOf(f.length()));
        return new android.webkit.WebResourceResponse("audio/wav", null, 200, "OK", h, new java.io.FileInputStream(f));
    }

    // ---------- save a file (audio notes) to Downloads/Nova ----------
    @JavascriptInterface public boolean saveFile(String name, String b64, String mime) {
        try {
            if (name == null || b64 == null) return false; name = name.replaceAll("[\\\\/:*?\"<>|\\u0000-\\u001f]+", " ").trim(); if (name.length() == 0) name = "nova-file";
            int comma = b64.indexOf(','); if (b64.startsWith("data:") && comma > 0) b64 = b64.substring(comma + 1);
            byte[] data = Base64.decode(b64, Base64.DEFAULT); if (mime == null || mime.length() == 0) mime = "application/octet-stream";
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                android.content.ContentValues cv = new android.content.ContentValues();
                cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name); cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/Nova"); cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1);
                android.net.Uri u = cr().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv); if (u == null) return false;
                OutputStream o = cr().openOutputStream(u); try { o.write(data); } finally { o.close(); }
                cv.clear(); cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0); cr().update(u, cv, null, null); return true;
            }
            android.net.Uri t = tree();
            if (t != null) { android.net.Uri d = android.provider.DocumentsContract.createDocument(cr(), rootDoc(t), mime, name); if (d == null) return false; OutputStream o = cr().openOutputStream(d); try { o.write(data); } finally { o.close(); } return true; }
            java.io.File dir = new java.io.File(android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS), "Nova"); dir.mkdirs();
            java.io.FileOutputStream f = new java.io.FileOutputStream(new java.io.File(dir, name)); try { f.write(data); } finally { f.close(); } return true;
        } catch (Throwable e) { return false; }
    }

    // ---------- TTS: streaming queue on MainActivity's engine (its listener fires onAndroidTtsDone for ids starting "last") ----------
    android.speech.tts.TextToSpeech mainTts() { try { java.lang.reflect.Field f = act.getClass().getDeclaredField("tts"); f.setAccessible(true); return (android.speech.tts.TextToSpeech) f.get(act); } catch (Throwable t) { return null; } }
    boolean mainReady() { try { java.lang.reflect.Field f = act.getClass().getDeclaredField("ttsReady"); f.setAccessible(true); return f.getBoolean(act); } catch (Throwable t) { return false; } }
    java.util.Locale qLocale; String qVoice;
    // best installed voice for a locale that needs no network (fast and works offline)
    static android.speech.tts.Voice localVoice(android.speech.tts.TextToSpeech t, java.util.Locale L) {
        android.speech.tts.Voice best = null; int bs = -1;
        try { for (android.speech.tts.Voice v : t.getVoices()) { java.util.Locale vl = v.getLocale(); if (vl == null || !vl.getLanguage().equals(L.getLanguage())) continue;
                if (v.isNetworkConnectionRequired()) continue; java.util.Set<String> ft = v.getFeatures(); if (ft != null && ft.contains(android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                int s = v.getQuality() + (L.getCountry().equals(vl.getCountry()) ? 1000 : 0); if (s > bs) { bs = s; best = v; } } } catch (Throwable e) {}
        return best;
    }
    @JavascriptInterface public boolean ttsQueue(String text, String lang, float rate, float pitch, boolean flush, boolean last, int seq) {
        android.speech.tts.TextToSpeech t = mainTts(); if (t == null || !mainReady() || text == null) return false;
        try {
            java.util.Locale L = java.util.Locale.forLanguageTag(lang == null || lang.length() == 0 ? "en-IN" : lang);
            if (flush || !L.equals(qLocale)) { if (t.isLanguageAvailable(L) >= 0) t.setLanguage(L); android.speech.tts.Voice v = localVoice(t, L); if (v != null) { t.setVoice(v); qVoice = v.getName(); } qLocale = L; }
            t.setSpeechRate(rate > 0 ? rate : 1f); t.setPitch(pitch > 0 ? pitch : 1f);
            return t.speak(text, flush ? android.speech.tts.TextToSpeech.QUEUE_FLUSH : android.speech.tts.TextToSpeech.QUEUE_ADD, null, (last ? "last" : "q") + "s" + seq) == android.speech.tts.TextToSpeech.SUCCESS;
        } catch (Throwable e) { return false; }
    }
    @JavascriptInterface public boolean ttsQueueEnd(int seq) { android.speech.tts.TextToSpeech t = mainTts(); if (t == null) return false; try { return t.playSilentUtterance(20, android.speech.tts.TextToSpeech.QUEUE_ADD, "lasts" + seq) == android.speech.tts.TextToSpeech.SUCCESS; } catch (Throwable e) { return false; } }
    @JavascriptInterface public String ttsVoices(String lang) {
        JSONArray a = new JSONArray(); android.speech.tts.TextToSpeech t = mainTts(); if (t == null) return "[]";
        try { java.util.Locale L = java.util.Locale.forLanguageTag(lang == null || lang.length() == 0 ? "en-IN" : lang);
            for (android.speech.tts.Voice v : t.getVoices()) { java.util.Locale vl = v.getLocale(); if (vl == null || !vl.getLanguage().equals(L.getLanguage())) continue;
                java.util.Set<String> ft = v.getFeatures(); JSONObject o = new JSONObject(); o.put("name", v.getName()); o.put("locale", vl.toLanguageTag()); o.put("net", v.isNetworkConnectionRequired()); o.put("q", v.getQuality());
                o.put("installed", ft == null || !ft.contains(android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)); a.put(o); } } catch (Throwable e) {}
        return a.toString();
    }
    @JavascriptInterface public String ttsInfo() {
        try { android.speech.tts.TextToSpeech t = mainTts(); JSONObject o = new JSONObject(); o.put("ready", mainReady()); if (t == null) return o.toString();
            o.put("engine", t.getDefaultEngine()); android.speech.tts.Voice cv = t.getVoice(); if (cv != null) { o.put("voice", cv.getName()); o.put("voiceNet", cv.isNetworkConnectionRequired()); }
            o.put("queueVoice", qVoice); o.put("en", new JSONArray(ttsVoices("en-IN"))); o.put("hi", new JSONArray(ttsVoices("hi-IN")));
            android.speech.tts.Voice le = localVoice(t, java.util.Locale.forLanguageTag("en-IN")), lh = localVoice(t, java.util.Locale.forLanguageTag("hi-IN"));
            o.put("offlineEn", le != null ? le.getName() : JSONObject.NULL); o.put("offlineHi", lh != null ? lh.getName() : JSONObject.NULL); return o.toString(); } catch (Throwable e) { return "{}"; }
    }

    // ---------- TTS to WAV file (audio notes with the offline phone voice): own engine, never interrupts Nova's voice ----------
    android.speech.tts.TextToSpeech ft; volatile int ftState; final List<Runnable> ftWait = new ArrayList<Runnable>();
    void tcb(String id, boolean ok, String err) { try { JSONObject o = new JSONObject(); o.put("id", id); o.put("ok", ok); if (ok) o.put("url", "/pdf-orbit-360/nova/nova-tts/" + id + ".wav"); if (err != null) o.put("error", err);
            final String js = "window.onNovaTtsFile&&window.onNovaTtsFile(" + o.toString() + ")"; web.post(new Runnable() { public void run() { try { web.evaluateJavascript(js, null); } catch (Throwable t) {} } }); } catch (Exception e) {} }
    void withFt(final Runnable r) {
        synchronized (ftWait) {
            if (ftState == 2) { r.run(); return; }
            if (ftState == -1) { ftState = 0; }
            ftWait.add(r); if (ftState == 1) return; ftState = 1;
        }
        act.runOnUiThread(new Runnable() { public void run() {
            try { ft = new android.speech.tts.TextToSpeech(act, new android.speech.tts.TextToSpeech.OnInitListener() { public void onInit(int st) {
                    List<Runnable> go; synchronized (ftWait) { ftState = st == android.speech.tts.TextToSpeech.SUCCESS ? 2 : -1; go = new ArrayList<Runnable>(ftWait); ftWait.clear(); }
                    if (ftState == 2) ft.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                        public void onStart(String id) {}
                        public void onDone(String id) { tcb(id, true, null); }
                        public void onError(String id) { tcb(id, false, "the TTS engine reported an error"); }
                        public void onError(String id, int code) { tcb(id, false, "the TTS engine reported error " + code); } });
                    for (Runnable x : go) { try { x.run(); } catch (Throwable e) {} } } }); }
            catch (Throwable e) { synchronized (ftWait) { ftState = -1; ftWait.clear(); } }
        } });
    }
    @JavascriptInterface public boolean ttsFile(final String id, final String text, final String lang, final String voice, final float rate) {
        if (id == null || !id.matches("[A-Za-z0-9_-]{1,40}") || text == null) return false;
        withFt(new Runnable() { public void run() {
            try { if (ftState != 2) { tcb(id, false, "no TTS engine"); return; }
                java.util.Locale L = java.util.Locale.forLanguageTag(lang == null || lang.length() == 0 ? "en-IN" : lang);
                if (ft.isLanguageAvailable(L) >= 0) ft.setLanguage(L);
                android.speech.tts.Voice pick = null;
                if (voice != null && voice.length() > 0) for (android.speech.tts.Voice v : ft.getVoices()) if (v.getName().equals(voice)) pick = v;
                if (pick == null) pick = localVoice(ft, L); if (pick != null) ft.setVoice(pick);
                ft.setSpeechRate(rate > 0 ? rate : 1f); ft.setPitch(1f);
                java.io.File f = new java.io.File(ttsDir(), id + ".wav");
                int r = ft.synthesizeToFile(text, new android.os.Bundle(), f, id);
                if (r != android.speech.tts.TextToSpeech.SUCCESS) tcb(id, false, "synthesizeToFile refused the text");
            } catch (Throwable e) { tcb(id, false, String.valueOf(e.getMessage())); } } });
        return true;
    }
    @JavascriptInterface public void ttsFileDel(String id) { try { if (id != null && id.matches("[A-Za-z0-9_-]{1,40}")) new java.io.File(ttsDir(), id + ".wav").delete(); } catch (Throwable e) {} }


    // =================== v5 (APK 1.6.1): routines/alarms, phone calendar, clipboard, system stats ===================
    static final int REQ_CAL = 0x4e10;
    static final String SCHED_ACT = "com.nova.agent.SCHED";
    static SharedPreferences schedPrefs(Context c) { return c.getSharedPreferences("nova_sched", Context.MODE_PRIVATE); }
    @JavascriptInterface public boolean schedSet(String json) {
        try { new JSONArray(json); } catch (Throwable e) { return false; }
        schedPrefs(act).edit().putString("list", json).apply(); armAll(act); return true;
    }
    @JavascriptInterface public String schedPending() {
        SharedPreferences p = schedPrefs(act); String s = p.getString("pending", "[]"); p.edit().putString("pending", "[]").apply(); return s;
    }
    @JavascriptInterface public String schedInfo() {
        try { JSONObject o = new JSONObject(); android.app.AlarmManager am = (android.app.AlarmManager) act.getSystemService(Context.ALARM_SERVICE);
            o.put("exact", android.os.Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms());
            android.app.NotificationManager nm = (android.app.NotificationManager) act.getSystemService(Context.NOTIFICATION_SERVICE);
            o.put("notif", android.os.Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled());
            o.put("armed", new JSONArray(schedPrefs(act).getString("armedJson", "[]"))); return o.toString(); } catch (Throwable e) { return "{}"; }
    }
    @JavascriptInterface public void schedAskExact() {
        act.runOnUiThread(new Runnable() { public void run() { try {
            if (android.os.Build.VERSION.SDK_INT >= 33 && act.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) act.requestPermissions(new String[]{ "android.permission.POST_NOTIFICATIONS" }, REQ_CAL + 1);
            if (android.os.Build.VERSION.SDK_INT >= 31) { android.app.AlarmManager am = (android.app.AlarmManager) act.getSystemService(Context.ALARM_SERVICE);
                if (!am.canScheduleExactAlarms()) { android.content.Intent i = new android.content.Intent("android.settings.REQUEST_SCHEDULE_EXACT_ALARM", android.net.Uri.parse("package:" + act.getPackageName())); act.startActivity(i); } }
        } catch (Throwable e) {} } });
    }
    // next occurrence strictly after `from`; days = JS weekdays 0=Sun..6=Sat
    static long nextOcc(JSONObject e, long from) {
        try {
            String kind = e.optString("kind", "daily");
            if ("once".equals(kind)) { long at = e.optLong("at", 0); return at > from ? at : 0; }
            String[] hm = e.optString("time", "08:00").split(":"); int h = Integer.parseInt(hm[0].trim()), m = Integer.parseInt(hm[1].trim());
            JSONArray days = e.optJSONArray("days");
            java.util.Calendar base = java.util.Calendar.getInstance(); base.setTimeInMillis(from);
            for (int i = 0; i <= 8; i++) {
                java.util.Calendar c = (java.util.Calendar) base.clone(); c.add(java.util.Calendar.DAY_OF_MONTH, i);
                c.set(java.util.Calendar.HOUR_OF_DAY, h); c.set(java.util.Calendar.MINUTE, m); c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
                if (c.getTimeInMillis() <= from) continue;
                if ("weekly".equals(kind)) { int wd = c.get(java.util.Calendar.DAY_OF_WEEK) - 1; boolean hit = false; if (days != null) for (int k = 0; k < days.length(); k++) if (days.optInt(k, -1) == wd) hit = true; if (!hit) continue; }
                return c.getTimeInMillis();
            }
        } catch (Throwable t) {}
        return 0;
    }
    static android.app.PendingIntent alarmPI(Context c, String id) {
        android.content.Intent i = new android.content.Intent(c, AlarmRx.class); i.setAction(SCHED_ACT); i.setData(android.net.Uri.parse("nova-sched://" + id)); i.putExtra("id", id);
        return android.app.PendingIntent.getBroadcast(c, 0, i, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
    }
    static synchronized void armAll(Context c) {
        try {
            SharedPreferences p = schedPrefs(c); JSONArray a = new JSONArray(p.getString("list", "[]"));
            android.app.AlarmManager am = (android.app.AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            JSONArray old = new JSONArray(p.getString("armedJson", "[]")); for (int i = 0; i < old.length(); i++) { try { am.cancel(alarmPI(c, old.getJSONObject(i).getString("id"))); } catch (Throwable e) {} }
            JSONArray armed = new JSONArray(); SharedPreferences.Editor ed = p.edit(); long now = System.currentTimeMillis();
            for (int i = 0; i < a.length(); i++) {
                JSONObject e = a.getJSONObject(i); if (!e.optBoolean("enabled", true)) continue; String id = e.optString("id", ""); if (id.length() == 0) continue;
                long t = nextOcc(e, Math.max(now, e.optLong("lastOcc", 0))); if (t <= 0) continue;
                android.app.PendingIntent pi = alarmPI(c, id);
                try { if (android.os.Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, t, pi); else am.setExactAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, t, pi); }
                catch (SecurityException se) { am.setAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, t, pi); }
                ed.putLong("at_" + id, t); JSONObject o = new JSONObject(); o.put("id", id); o.put("at", t); armed.put(o);
            }
            ed.putString("armedJson", armed.toString()).apply();
        } catch (Throwable t) {}
    }
    static boolean appForeground() {
        try { android.app.ActivityManager.RunningAppProcessInfo i = new android.app.ActivityManager.RunningAppProcessInfo(); android.app.ActivityManager.getMyMemoryState(i);
            return i.importance == android.app.ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND; } catch (Throwable t) { return false; }
    }
    static void fire(Context c, String id) {
        try {
            SharedPreferences p = schedPrefs(c); JSONArray a = new JSONArray(p.getString("list", "[]")); JSONObject e = null;
            for (int i = 0; i < a.length(); i++) if (id != null && id.equals(a.getJSONObject(i).optString("id"))) e = a.getJSONObject(i);
            if (e == null) return;
            long occ = p.getLong("at_" + id, System.currentTimeMillis());
            e.put("lastOcc", occ); if ("once".equals(e.optString("kind"))) e.put("enabled", false);
            JSONArray pend = new JSONArray(p.getString("pending", "[]")); JSONObject po = new JSONObject(); po.put("id", id); po.put("occ", occ); pend.put(po);
            JSONArray keep = new JSONArray(); long now = System.currentTimeMillis(); for (int i = 0; i < pend.length(); i++) if (now - pend.getJSONObject(i).optLong("occ") < 6 * 3600000L) keep.put(pend.getJSONObject(i));
            p.edit().putString("list", a.toString()).putString("pending", keep.toString()).apply();
            final TvBridge b = INST; boolean fg = appForeground() && b != null && !b.act.isFinishing() && !b.act.isDestroyed();
            if (fg) { final String js = "window.onNovaSchedule&&window.onNovaSchedule(" + JSONObject.quote(id) + "," + occ + ")"; b.web.post(new Runnable() { public void run() { try { b.web.evaluateJavascript(js, null); } catch (Throwable t) {} } }); }
            else notifySched(c, id, e.optString("title", "Nova routine"), e.optString("say", e.optString("prompt", "")));
        } catch (Throwable t) {}
        armAll(c);
    }
    static void notifySched(Context c, String id, String title, String text) {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (android.os.Build.VERSION.SDK_INT >= 26) { android.app.NotificationChannel ch = new android.app.NotificationChannel("nova_sched", "Nova routines", android.app.NotificationManager.IMPORTANCE_HIGH); ch.setDescription("Scheduled routines and the morning briefing"); nm.createNotificationChannel(ch); }
            android.content.Intent li = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName()); if (li == null) li = new android.content.Intent(); li.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP); li.putExtra("nova_sched", id);
            android.app.PendingIntent ci = android.app.PendingIntent.getActivity(c, id.hashCode(), li, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
            android.app.Notification.Builder nb = android.os.Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, "nova_sched") : new android.app.Notification.Builder(c);
            nb.setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle("⏰ " + title).setContentText(text.length() > 0 ? "Tap to run: " + text : "Tap to open Nova").setAutoCancel(true).setContentIntent(ci).setCategory(android.app.Notification.CATEGORY_REMINDER);
            nm.notify(0x4e00 + (id.hashCode() & 0xfff), nb.build());
        } catch (Throwable t) {}
    }
    /** Alarm + boot receiver (manifest: com.nova.agent.TvBridge$AlarmRx). */
    public static class AlarmRx extends android.content.BroadcastReceiver {
        public AlarmRx() {}
        @Override public void onReceive(Context c, android.content.Intent in) {
            String a = in == null ? null : in.getAction();
            if (SCHED_ACT.equals(a)) fire(c, in.getStringExtra("id")); else armAll(c);
        }
    }

    // ---------- phone calendar (CalendarContract; Google Calendar synced to the phone) ----------
    static final String[] CALP = { "android.permission.READ_CALENDAR", "android.permission.WRITE_CALENDAR" };
    boolean has(String p) { return act.checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED; }
    @JavascriptInterface public String calPerm(boolean ask) {
        boolean r = has(CALP[0]), w = has(CALP[1]); if (r && w) return "granted";
        if (ask) act.runOnUiThread(new Runnable() { public void run() { try { act.requestPermissions(CALP, REQ_CAL); } catch (Throwable e) {} } });
        return r ? "read" : "none";
    }
    @JavascriptInterface public String calEvents(double fromD, double toD) {
        long from = (long) fromD, to = (long) toD; JSONArray out = new JSONArray(); android.database.Cursor c = null;
        try {
            if (!has(CALP[0])) return "{\"error\":\"no_permission\"}";
            android.net.Uri.Builder b = android.provider.CalendarContract.Instances.CONTENT_URI.buildUpon(); android.content.ContentUris.appendId(b, from); android.content.ContentUris.appendId(b, to);
            String[] cols = { android.provider.CalendarContract.Instances.EVENT_ID, android.provider.CalendarContract.Instances.TITLE, android.provider.CalendarContract.Instances.BEGIN, android.provider.CalendarContract.Instances.END,
                android.provider.CalendarContract.Instances.ALL_DAY, android.provider.CalendarContract.Instances.EVENT_LOCATION, android.provider.CalendarContract.Instances.CALENDAR_DISPLAY_NAME, android.provider.CalendarContract.Instances.DESCRIPTION, android.provider.CalendarContract.Instances.VISIBLE };
            c = cr().query(b.build(), cols, null, null, android.provider.CalendarContract.Instances.BEGIN + " ASC");
            while (c != null && c.moveToNext() && out.length() < 300) {
                if (c.getInt(8) == 0) continue;
                JSONObject o = new JSONObject(); o.put("id", c.getLong(0)); o.put("title", c.isNull(1) ? "(no title)" : c.getString(1)); o.put("begin", c.getLong(2)); o.put("end", c.getLong(3)); o.put("allDay", c.getInt(4) == 1);
                o.put("location", c.isNull(5) ? "" : c.getString(5)); o.put("calendar", c.isNull(6) ? "" : c.getString(6)); String d = c.isNull(7) ? "" : c.getString(7); o.put("notes", d.length() > 300 ? d.substring(0, 300) : d); out.put(o);
            }
            return out.toString();
        } catch (Throwable e) { return "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; } finally { if (c != null) c.close(); }
    }
    @JavascriptInterface public String calList() {
        JSONArray out = new JSONArray(); android.database.Cursor c = null;
        try { if (!has(CALP[0])) return "{\"error\":\"no_permission\"}";
            c = cr().query(android.provider.CalendarContract.Calendars.CONTENT_URI, new String[]{ android.provider.CalendarContract.Calendars._ID, android.provider.CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, android.provider.CalendarContract.Calendars.ACCOUNT_TYPE, android.provider.CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL, android.provider.CalendarContract.Calendars.IS_PRIMARY, android.provider.CalendarContract.Calendars.VISIBLE }, null, null, null);
            while (c != null && c.moveToNext()) { JSONObject o = new JSONObject(); o.put("id", c.getLong(0)); o.put("name", c.getString(1)); o.put("type", c.getString(2)); o.put("access", c.getInt(3)); o.put("primary", c.getInt(4) == 1); o.put("visible", c.getInt(5) == 1); out.put(o); }
            return out.toString();
        } catch (Throwable e) { return "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; } finally { if (c != null) c.close(); }
    }
    @JavascriptInterface public String calAdd(String title, double beginD, double endD, boolean allDay, String loc, String desc) {
        android.database.Cursor c = null;
        try {
            if (!has(CALP[1])) return "{\"error\":\"no_permission\"}";
            long calId = -1, best = -1; String calName = "";
            c = cr().query(android.provider.CalendarContract.Calendars.CONTENT_URI, new String[]{ android.provider.CalendarContract.Calendars._ID, android.provider.CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, android.provider.CalendarContract.Calendars.ACCOUNT_TYPE, android.provider.CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL, android.provider.CalendarContract.Calendars.IS_PRIMARY, android.provider.CalendarContract.Calendars.VISIBLE }, null, null, null);
            while (c != null && c.moveToNext()) {
                if (c.getInt(3) < android.provider.CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR || c.getInt(5) == 0) continue;
                long score = (c.getInt(4) == 1 ? 4 : 0) + ("com.google".equals(c.getString(2)) ? 2 : 0) + (c.getInt(3) >= android.provider.CalendarContract.Calendars.CAL_ACCESS_OWNER ? 1 : 0);
                if (score > best) { best = score; calId = c.getLong(0); calName = c.getString(1); }
            }
            if (calId < 0) return "{\"error\":\"no_writable_calendar\"}";
            android.content.ContentValues v = new android.content.ContentValues();
            v.put(android.provider.CalendarContract.Events.CALENDAR_ID, calId); v.put(android.provider.CalendarContract.Events.TITLE, title);
            v.put(android.provider.CalendarContract.Events.DTSTART, (long) beginD); v.put(android.provider.CalendarContract.Events.DTEND, (long) endD);
            v.put(android.provider.CalendarContract.Events.ALL_DAY, allDay ? 1 : 0); v.put(android.provider.CalendarContract.Events.EVENT_TIMEZONE, allDay ? "UTC" : java.util.TimeZone.getDefault().getID());
            if (loc != null && loc.length() > 0) v.put(android.provider.CalendarContract.Events.EVENT_LOCATION, loc);
            if (desc != null && desc.length() > 0) v.put(android.provider.CalendarContract.Events.DESCRIPTION, desc);
            android.net.Uri u = cr().insert(android.provider.CalendarContract.Events.CONTENT_URI, v);
            if (u == null) return "{\"error\":\"insert_failed\"}";
            JSONObject o = new JSONObject(); o.put("ok", true); o.put("id", android.content.ContentUris.parseId(u)); o.put("calendar", calName); return o.toString();
        } catch (Throwable e) { return "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; } finally { if (c != null) c.close(); }
    }

    // ---------- clipboard ----------
    @JavascriptInterface public String clipGet() {
        final String[] r = { null }; final java.util.concurrent.CountDownLatch l = new java.util.concurrent.CountDownLatch(1);
        act.runOnUiThread(new Runnable() { public void run() { try { android.content.ClipboardManager cm = (android.content.ClipboardManager) act.getSystemService(Context.CLIPBOARD_SERVICE);
            android.content.ClipData d = cm.getPrimaryClip(); if (d != null && d.getItemCount() > 0) { CharSequence t = d.getItemAt(0).coerceToText(act); r[0] = t == null ? "" : t.toString(); } else r[0] = ""; } catch (Throwable e) {} l.countDown(); } });
        try { l.await(2, java.util.concurrent.TimeUnit.SECONDS); } catch (Throwable e) {}
        try { JSONObject o = new JSONObject(); o.put("ok", r[0] != null); o.put("text", r[0] == null ? "" : (r[0].length() > 20000 ? r[0].substring(0, 20000) : r[0])); return o.toString(); } catch (Throwable e) { return "{\"ok\":false}"; }
    }
    @JavascriptInterface public boolean clipSet(final String text) {
        act.runOnUiThread(new Runnable() { public void run() { try { android.content.ClipboardManager cm = (android.content.ClipboardManager) act.getSystemService(Context.CLIPBOARD_SERVICE); cm.setPrimaryClip(android.content.ClipData.newPlainText("Nova", text == null ? "" : text)); } catch (Throwable e) {} } });
        return true;
    }

    // ---------- system stats ----------
    @JavascriptInterface public String systemStats() {
        try {
            JSONObject o = new JSONObject();
            android.app.ActivityManager am = (android.app.ActivityManager) act.getSystemService(Context.ACTIVITY_SERVICE); android.app.ActivityManager.MemoryInfo mi = new android.app.ActivityManager.MemoryInfo(); am.getMemoryInfo(mi);
            o.put("ramTotal", mi.totalMem); o.put("ramAvail", mi.availMem); o.put("lowMemory", mi.lowMemory);
            android.os.StatFs fs = new android.os.StatFs(android.os.Environment.getDataDirectory().getPath()); o.put("storageTotal", fs.getTotalBytes()); o.put("storageFree", fs.getAvailableBytes());
            o.put("cores", Runtime.getRuntime().availableProcessors()); o.put("abi", android.os.Build.SUPPORTED_ABIS.length > 0 ? android.os.Build.SUPPORTED_ABIS[0] : "");
            o.put("model", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL); o.put("android", android.os.Build.VERSION.RELEASE); o.put("sdk", android.os.Build.VERSION.SDK_INT);
            o.put("uptimeMs", android.os.SystemClock.elapsedRealtime());
            Runtime rt = Runtime.getRuntime(); o.put("appHeapUsed", rt.totalMemory() - rt.freeMemory()); o.put("appHeapMax", rt.maxMemory());
            try { android.os.BatteryManager bm = (android.os.BatteryManager) act.getSystemService(Context.BATTERY_SERVICE); o.put("battery", bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY)); o.put("charging", bm.isCharging()); } catch (Throwable e) {}
            try { if (android.os.Build.VERSION.SDK_INT >= 29) { android.os.PowerManager pm = (android.os.PowerManager) act.getSystemService(Context.POWER_SERVICE); o.put("thermal", pm.getCurrentThermalStatus()); } } catch (Throwable e) {}
            return o.toString();
        } catch (Throwable e) { return "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
    }

}
