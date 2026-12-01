package com.jarvis.autosend;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;

/** Lets the JARVIS app (same signing key only) read notifications and send replies. */
public class NotifProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }
    @Override public Bundle call(String method, String arg, Bundle extras) {
        Bundle r = new Bundle();
        if (getContext().checkCallingPermission("com.jarvis.permission.AUTOSEND") != android.content.pm.PackageManager.PERMISSION_GRANTED) { r.putString("json", "{\"error\":\"denied\"}"); return r; }
        if ("status".equals(method)) r.putString("json", "{\"enabled\":" + (NotifListener.self != null) + "}");
        else if ("list".equals(method)) {
            long since = extras != null ? extras.getLong("since", 0) : 0; int limit = extras != null ? extras.getInt("limit", 40) : 40;
            r.putString("json", NotifListener.self == null ? "{\"error\":\"notification access off\"}" : NotifListener.list(arg, since, limit));
        } else if ("reply".equals(method)) r.putString("json", NotifListener.reply(arg, extras != null ? extras.getString("text", "") : ""));
        return r;
    }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri u) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
