package com.jarvis.autosend;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.Toast;

/** Opening the add-on: ?notif=1 opens Notification access, otherwise Accessibility. */
public class SetupActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        boolean notif = getIntent() != null && getIntent().getBooleanExtra("notif", false);
        Toast.makeText(this, notif ? "Turn ON \"JARVIS Auto-Send\" for notification access" : "Turn ON \"JARVIS Auto-Send\"", Toast.LENGTH_LONG).show();
        startActivity(new Intent(notif ? Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS : Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
