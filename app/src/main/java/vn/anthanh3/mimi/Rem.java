package vn.anthanh3.mimi;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** Lịch nhắc dạy: lưu danh sách nhắc, đặt báo thức Android, hiện thông báo có tiếng. */
public final class Rem {
    static final String CH = "nhac_lich_day";
    static final String CH_VIEC = "nhac_viec_can_lam";
    static final String CH_IM = "nhac_viec_im_lang";
    static final long WEEK = 7L * 24 * 3600 * 1000;
    private Rem() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("mimi_rem", Context.MODE_PRIVATE); }

    static PendingIntent pi(Context c, int code, String text, String id) { return pi(c, code, text, id, null); }

    static PendingIntent pi(Context c, int code, String text, String id, JSONObject o) {
        Intent i = new Intent(c, ReminderReceiver.class);
        i.setAction("vn.anthanh3.mimi.NHAC." + id);
        i.putExtra("text", text);
        i.putExtra("id", id);
        if (o != null) {
            i.putExtra("full", o.optBoolean("full"));
            i.putExtra("quiet", o.optBoolean("quiet"));
            i.putExtra("imp", o.optBoolean("imp"));
            i.putExtra("once", o.optBoolean("once"));
            i.putExtra("sn", o.optInt("sn", 0));
        }
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, code, i, fl);
    }

    static boolean exactOk(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    static void at(Context c, long t, String text, String id) { at(c, t, text, id, null); }

    /** Mở Mimi khi chạm vào thông báo hoặc biểu tượng báo thức. */
    static PendingIntent openPi(Context c, String text, String id, boolean quiet) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.setAction("vn.anthanh3.mimi.MO." + id);
        i.putExtra("nhac", text);
        i.putExtra("nid", id);
        i.putExtra("quiet", quiet);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(c, ("mo" + id).hashCode(), i, fl);
    }

    static void at(Context c, long t, String text, String id, JSONObject o) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent p = pi(c, id.hashCode(), text, id, o);
        boolean alarm = o != null && o.optBoolean("full") && (!o.optBoolean("quiet") || o.optBoolean("imp"));
        try {
            if (alarm && Build.VERSION.SDK_INT >= 23 && exactOk(c)) am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, openPi(c, text, id, false)), p);
            else if (Build.VERSION.SDK_INT >= 23 && exactOk(c)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
            else if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
            else am.setExact(AlarmManager.RTC_WAKEUP, t, p);
        } catch (SecurityException e) {
            if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
        }
    }

    /** Thay toàn bộ lịch nhắc bằng danh sách mới từ Mimi: [{id, t, text}]. */
    static void setAll(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        try {
            JSONArray old = new JSONArray(prefs(c).getString("list", "[]"));
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.getJSONObject(i);
                if (am != null) am.cancel(pi(c, o.optString("id").hashCode(), o.optString("text"), o.optString("id")));
            }
        } catch (Exception ignored) {}
        prefs(c).edit().putString("list", json == null ? "[]" : json).apply();
        reschedule(c);
    }

    /** Đặt lại mọi lời nhắc còn ở tương lai (dùng khi mở máy lại). Lời nhắc đã qua thì dời sang tuần sau. */
    static void reschedule(Context c) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("list", "[]"));
            long now = System.currentTimeMillis();
            JSONArray keep = new JSONArray();
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                long t = o.optLong("t");
                if (o.optBoolean("once")) { if (t <= now) continue; } // nhắc việc một lần: đã qua thì bỏ
                else while (t <= now) t += WEEK;
                o.put("t", t);
                at(c, t, o.optString("text"), o.optString("id"), o);
                keep.put(o);
            }
            prefs(c).edit().putString("list", keep.toString()).apply();
        } catch (Exception ignored) {}
    }

    /** Sau khi nhắc xong, đặt lại lời nhắc đó cho tuần sau (Mimi sẽ cập nhật lại khi được mở). */
    static void fired(Context c, String id) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("list", "[]")), out = new JSONArray();
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                if (id.equals(o.optString("id"))) {
                    if (o.optBoolean("once")) continue; // nhắc việc: nhắc xong thì bỏ
                    long t = o.optLong("t") + WEEK;
                    boolean dup = false; // tuần sau đã có lời nhắc này (Mimi đặt sẵn 3 tuần) thì không đặt thêm, tránh nhắc 2–3 lần
                    for (int j = 0; j < a.length(); j++) {
                        JSONObject x = a.getJSONObject(j);
                        if (j != i && Math.abs(x.optLong("t") - t) < 60000 && x.optString("text").equals(o.optString("text"))) dup = true;
                    }
                    if (dup) continue;
                    o.put("t", t);
                    at(c, t, o.optString("text"), id, o);
                }
                out.put(o);
            }
            prefs(c).edit().putString("list", out.toString()).apply();
        } catch (Exception ignored) {}
    }

    static void channel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CH) != null) return;
        NotificationChannel ch = new NotificationChannel(CH, "Nhắc lịch dạy", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Mimi nhắc trước giờ vào tiết có dạy");
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
    }

    /** Kênh nhắc việc: có chuông báo thức; kênh im lặng: chỉ rung (đang trong giờ dạy). */
    static void channels(Context c) {
        channel(c);
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CH_VIEC) == null) {
            NotificationChannel ch = new NotificationChannel(CH_VIEC, "Nhắc việc cần làm", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Mimi nhắc việc trước 30 phút và trước 5 phút");
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 400, 200, 400});
            android.media.AudioAttributes aa = new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ALARM).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
            ch.setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION), aa);
            ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_IM) == null) {
            NotificationChannel ch = new NotificationChannel(CH_IM, "Nhắc việc trong giờ dạy (chỉ rung)", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setSound(null, null);
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 300, 150, 300});
            nm.createNotificationChannel(ch);
        }
    }
}
