package com.jarvis.agent;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Restores saved reminders after a phone restart or an app update. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { ReminderReceiver.restoreAll(c); }
}
