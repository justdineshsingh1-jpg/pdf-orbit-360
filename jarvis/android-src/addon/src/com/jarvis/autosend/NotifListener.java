package com.jarvis.autosend;

import android.app.Notification;
import android.app.RemoteInput;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Iterator;

/** Keeps the last few hundred notifications in memory (never on disk) so JARVIS can summarise them. */
public class NotifListener extends NotificationListenerService {
    static NotifListener self;
    static final ArrayDeque<JSONObject> LOG = new ArrayDeque<>();
    static final HashMap<String, Notification.Action> REPLY = new HashMap<>();

    @Override public void onListenerConnected() {
        self = this;
        try { for (StatusBarNotification s : getActiveNotifications()) add(s); } catch (Exception ignored) {}
    }
    @Override public void onListenerDisconnected() { self = null; }
    @Override public void onNotificationPosted(StatusBarNotification s) { add(s); }

    static synchronized void add(StatusBarNotification s) {
        try {
            Notification n = s.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            if ((n.flags & Notification.FLAG_ONGOING_EVENT) != 0 && !"call".equals(n.category)) return;
            String pkg = s.getPackageName();
            if ("com.jarvis.agent".equals(pkg) || "android".equals(pkg) || "com.android.systemui".equals(pkg)) return;
            Bundle e = n.extras;
            String title = str(e.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(e.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (text.isEmpty()) text = str(e.getCharSequence(Notification.EXTRA_TEXT));
            CharSequence[] lines = e.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
            if (lines != null && lines.length > 0) { StringBuilder b = new StringBuilder(); for (CharSequence l : lines) b.append(l).append('\n'); text = b.toString().trim(); }
            if (title.isEmpty() && text.isEmpty()) return;
            String key = s.getKey();
            for (Iterator<JSONObject> it = LOG.iterator(); it.hasNext();) { JSONObject o = it.next(); if (key.equals(o.optString("key")) && text.equals(o.optString("text"))) it.remove(); }
            boolean canReply = false;
            if (n.actions != null) for (Notification.Action a : n.actions) {
                RemoteInput[] ri = a.getRemoteInputs();
                if (ri != null && ri.length > 0) { REPLY.put(key, a); canReply = true; break; }
            }
            JSONObject o = new JSONObject().put("key", key).put("app", appName(pkg)).put("pkg", pkg)
                .put("title", title).put("text", text.length() > 600 ? text.substring(0, 600) + "…" : text)
                .put("time", s.getPostTime()).put("canReply", canReply);
            LOG.addLast(o);
            while (LOG.size() > 300) { JSONObject old = LOG.removeFirst(); REPLY.remove(old.optString("key")); }
        } catch (Exception ignored) {}
    }

    static String str(CharSequence c) { return c == null ? "" : c.toString().trim(); }
    static String appName(String pkg) {
        switch (pkg) {
            case "com.whatsapp": return "WhatsApp"; case "com.whatsapp.w4b": return "WhatsApp Business";
            case "com.google.android.gm": return "Gmail"; case "com.google.android.apps.messaging": return "Messages";
            case "org.telegram.messenger": return "Telegram"; case "com.instagram.android": return "Instagram";
            case "com.facebook.orca": return "Messenger"; case "com.google.android.dialer": return "Phone";
            default:
                try { NotifListener s = self; if (s != null) return s.getPackageManager().getApplicationLabel(s.getPackageManager().getApplicationInfo(pkg, 0)).toString(); } catch (Exception ignored) {}
                return pkg;
        }
    }

    static synchronized String list(String app, long sinceMs, int limit) {
        JSONArray out = new JSONArray();
        String f = app == null ? "" : app.toLowerCase();
        JSONObject[] all = LOG.toArray(new JSONObject[0]);
        for (int i = all.length - 1; i >= 0 && out.length() < limit; i--) {
            JSONObject o = all[i];
            if (o.optLong("time") < sinceMs) continue;
            if (!f.isEmpty() && !o.optString("app").toLowerCase().contains(f) && !o.optString("pkg").toLowerCase().contains(f)) continue;
            out.put(o);
        }
        return out.toString();
    }

    static String reply(String key, String text) {
        try {
            NotifListener s = self;
            Notification.Action a = REPLY.get(key);
            if (s == null) return "{\"ok\":false,\"error\":\"Notification access is off\"}";
            if (a == null) return "{\"ok\":false,\"error\":\"That notification can't be replied to (or it was cleared)\"}";
            android.content.Intent in = new android.content.Intent();
            Bundle b = new Bundle();
            for (RemoteInput ri : a.getRemoteInputs()) b.putCharSequence(ri.getResultKey(), text);
            RemoteInput.addResultsToIntent(a.getRemoteInputs(), in, b);
            a.actionIntent.send(s, 0, in);
            return "{\"ok\":true}";
        } catch (Exception e) { return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
    }
}
