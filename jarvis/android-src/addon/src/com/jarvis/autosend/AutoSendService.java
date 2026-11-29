package com.jarvis.autosend;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.List;

/** Presses WhatsApp's Send button once, only right after JARVIS opened a chat for an approved message. */
public class AutoSendService extends AccessibilityService {
    private static String armedPkg = null;
    private static long armedUntil = 0;
    private static final Handler H = new Handler(Looper.getMainLooper());

    static void report(android.content.Context c, String json) {
        Intent i = new Intent("com.jarvis.agent.AUTOSEND_RESULT");
        i.setPackage("com.jarvis.agent");
        i.putExtra("json", json);
        c.sendBroadcast(i, "com.jarvis.permission.AUTOSEND");
    }
    static android.content.Context ctx;
    @Override protected void onServiceConnected() { ctx = this; }

    static void arm(String pkg) {
        armedPkg = pkg;
        armedUntil = System.currentTimeMillis() + 25000;
        H.postDelayed(() -> {
            if (armedPkg != null && System.currentTimeMillis() >= armedUntil) {
                armedPkg = null;
                if (ctx != null) report(ctx, "{\"ok\":false,\"error\":\"WhatsApp Send button not found in time (is the number on WhatsApp?)\"}");
            }
        }, 25500);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (armedPkg == null || event == null || event.getPackageName() == null) return;
        if (System.currentTimeMillis() > armedUntil) { armedPkg = null; return; }
        if (!armedPkg.contentEquals(event.getPackageName())) return;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;
        AccessibilityNodeInfo send = find(root, armedPkg + ":id/send");
        if (send == null) send = findByDesc(root, "Send");
        if (send == null) return;
        AccessibilityNodeInfo target = send;
        while (target != null && !target.isClickable()) target = target.getParent();
        if (target == null) return;
        armedPkg = null;
        boolean ok = target.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        report(this, ok ? "{\"ok\":true}" : "{\"ok\":false,\"error\":\"Could not press Send\"}");
        H.postDelayed(this::backToJarvis, 1200);
    }

    private AccessibilityNodeInfo find(AccessibilityNodeInfo root, String id) {
        List<AccessibilityNodeInfo> l = root.findAccessibilityNodeInfosByViewId(id);
        return (l != null && !l.isEmpty()) ? l.get(0) : null;
    }

    private AccessibilityNodeInfo findByDesc(AccessibilityNodeInfo n, String desc) {
        if (n == null) return null;
        CharSequence d = n.getContentDescription();
        if (d != null && desc.equalsIgnoreCase(d.toString().trim())) return n;
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo r = findByDesc(n.getChild(i), desc);
            if (r != null) return r;
        }
        return null;
    }

    private void backToJarvis() {
        Intent i = getPackageManager().getLaunchIntentForPackage("com.jarvis.agent");
        if (i == null) return;
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try { startActivity(i); } catch (Exception ignored) {}
    }

    @Override public void onInterrupt() {}
}
