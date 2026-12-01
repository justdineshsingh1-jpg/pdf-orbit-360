package com.jarvis.agent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.app.AlarmManager;
import android.content.SharedPreferences;
import org.json.JSONObject;
import java.util.Iterator;

public class ReminderReceiver extends BroadcastReceiver {
    private static final String CHANNEL_ID = "jarvis_reminders";

    static SharedPreferences store(Context c) { return c.getSharedPreferences("jarvis_reminders", Context.MODE_PRIVATE); }

    /** Schedule one reminder and remember it so it survives a restart. */
    static boolean schedule(Context c, String id, String title, long at) { return schedule(c, id, title, at, 0); }
    static boolean schedule(Context c, String id, String title, long at, long repeat) {
        try {
            if (id == null || id.isEmpty()) id = "r" + at;
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Intent i = new Intent(c, ReminderReceiver.class);
            int code = id.hashCode();
            i.putExtra("title", title); i.putExtra("notifId", code); i.putExtra("rid", id); i.putExtra("at", at); i.putExtra("repeat", repeat);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(c, code, i, flags);
            if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); else am.set(AlarmManager.RTC_WAKEUP, at, pi);
            store(c).edit().putString(id, new JSONObject().put("title", title).put("at", at).put("repeat", repeat).toString()).apply();
            return true;
        } catch (Exception e) { return false; }
    }

    static boolean cancel(Context c, String id) {
        try {
            Intent i = new Intent(c, ReminderReceiver.class);
            int flags = PendingIntent.FLAG_NO_CREATE | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(c, id.hashCode(), i, flags);
            if (pi != null) ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(pi);
            store(c).edit().remove(id).apply();
            return true;
        } catch (Exception e) { return false; }
    }

    /** After boot: re-arm future reminders; ones missed while the phone was off (last 24 h) fire now. */
    static void restoreAll(Context c) {
        long now = System.currentTimeMillis();
        SharedPreferences sp = store(c);
        for (String id : new java.util.ArrayList<>(sp.getAll().keySet())) {
            try {
                JSONObject o = new JSONObject(sp.getString(id, "{}"));
                long at = o.optLong("at"), rep = o.optLong("repeat"); String title = o.optString("title", "JARVIS Reminder");
                if (rep > 0) while (at <= now) at += rep;
                if (at > now) schedule(c, id, title, at, rep);
                else if (now - at < 24L * 3600 * 1000) schedule(c, id, title + " (missed while phone was off)", now + 5000);
                else sp.edit().remove(id).apply();
            } catch (Exception e) { sp.edit().remove(id).apply(); }
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String rid = intent.getStringExtra("rid");
        long rep = intent.getLongExtra("repeat", 0);
        if (rid != null) {
            if (rep > 0) { long next = intent.getLongExtra("at", System.currentTimeMillis()) + rep; while (next <= System.currentTimeMillis()) next += rep;
                schedule(context, rid, intent.getStringExtra("title"), next, rep); }
            else store(context).edit().remove(rid).apply();
        }
        String title = intent.getStringExtra("title");
        if (title == null || title.isEmpty()) title = "JARVIS Reminder";
        int notifId = intent.getIntExtra("notifId", (int) (System.currentTimeMillis() & 0xffff));

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "JARVIS Reminders",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Smart reminders and briefings from JARVIS");
            nm.createNotificationChannel(ch);
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(context, notifId, openIntent, flags);

        Notification.Builder builder = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context);

        builder.setSmallIcon(android.R.drawable.ic_dialog_info)
               .setContentTitle("J.A.R.V.I.S. Reminder")
               .setContentText(title)
               .setAutoCancel(true)
               .setContentIntent(pi);

        nm.notify(notifId, builder.build());
    }
}
