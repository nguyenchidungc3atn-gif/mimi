package vn.anthanh3.mimi;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Chế độ "Mimi trên màn hình khóa": thông báo cố định, chạm để gọi Mimi. */
public final class LockNoti {
    static final String CH = "mimi_khoa", PREF = "mimi_khoa";
    static final int ID = 47321;
    private LockNoti() {}

    static boolean on(Context c) { return c.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean("on", false); }

    static void set(Context c, boolean v) {
        c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putBoolean("on", v).apply();
        if (v) show(c); else cancel(c);
    }

    static void show(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "Mimi trên màn hình khóa", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Thông báo cố định để gọi Mimi khi máy đang khóa");
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class).putExtra("khoa", true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(c, ID, open, fl);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle("Mimi").setContentText("Chạm để gọi Mimi")
            .setContentIntent(pi).setOngoing(true).setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_SERVICE);
        try { nm.notify(ID, b.build()); } catch (Exception ignored) {}
    }

    static void cancel(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(ID);
    }
}
