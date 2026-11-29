package com.jarvis.autosend;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ArmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String pkg = i.getStringExtra("pkg");
        if ("com.whatsapp".equals(pkg) || "com.whatsapp.w4b".equals(pkg)) AutoSendService.arm(pkg);
    }
}
