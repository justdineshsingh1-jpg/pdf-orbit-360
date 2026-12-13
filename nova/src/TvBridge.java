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

    public TvBridge(Activity a, WebView w) { act = a; web = w; sp = a.getSharedPreferences("nova_tv", Context.MODE_PRIVATE); }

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
    @JavascriptInterface public String ver() { return "3"; }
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
}
