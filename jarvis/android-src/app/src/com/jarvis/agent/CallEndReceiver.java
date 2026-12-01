package com.jarvis.agent;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** "End call" button on the JARVIS call notification. */
public class CallEndReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { MainActivity.endCallStatic(c); }
}
