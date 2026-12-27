package vn.anthanh3.mimi;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.RingtoneManager;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONObject;

/** Đến giờ nhắc: nếu Mimi đang mở thì Mimi tự nói; nếu không thì hiện thông báo.
 *  Nhắc việc cần làm: hiện màn hình nhắc toàn màn hình và tự mở Mimi (khi máy cho phép). */
public class ReminderReceiver extends BroadcastReceiver {
    static final String ACK = "vn.anthanh3.mimi.DA_BIET.";
    static final String SNZ = "vn.anthanh3.mimi.NHAC_LAI.";

    static PendingIntent act(Context c, String action, String text, String id, int sn) {
        Intent i = new Intent(c, ReminderReceiver.class);
        i.setAction(action + id);
        i.putExtra("text", text);
        i.putExtra("id", id);
        i.putExtra("sn", sn);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, (action + id).hashCode(), i, fl);
    }

    @Override
    public void onReceive(Context c, Intent in) {
        String text = in.getStringExtra("text"), id = in.getStringExtra("id"), a = in.getAction();
        if (text == null) text = "Sắp đến giờ dạy.";
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (a != null && a.startsWith(ACK)) { if (nm != null && id != null) nm.cancel(id.hashCode()); return; }
        if (a != null && a.startsWith(SNZ)) { // nhắc lại sau 5 phút, tối đa 3 lần
            if (nm != null && id != null) nm.cancel(id.hashCode());
            int sn = in.getIntExtra("sn", 0) + 1;
            if (sn <= 3 && id != null) {
                try {
                    JSONObject o = new JSONObject().put("full", true).put("once", true).put("sn", sn);
                    String nid = id.replaceAll("_h\\d+$", "") + "_h" + sn;
                    String t2 = text.startsWith("Nhắc lại: ") ? text : "Nhắc lại: " + text;
                    Rem.at(c, System.currentTimeMillis() + 5 * 60000L, t2, nid, o);
                } catch (Exception ignored) {}
            }
            return;
        }
        boolean full = in.getBooleanExtra("full", false), quiet = in.getBooleanExtra("quiet", false), imp = in.getBooleanExtra("imp", false);
        int sn = in.getIntExtra("sn", 0);
        if (id != null) Rem.fired(c, id);
        if (MainActivity.visible) { MainActivity.nhacNow(text, id, quiet && !imp); return; }
        if (nm == null) return;
        Rem.channels(c);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        if (!full && !quiet) { // nhắc tiết dạy như cũ
            Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 1, open, fl);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, Rem.CH) : new Notification.Builder(c);
            b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle("Mimi nhắc lịch dạy").setContentText(text)
             .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(pi);
            if (Build.VERSION.SDK_INT < 26) {
                b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
                b.setPriority(Notification.PRIORITY_HIGH);
                b.setDefaults(Notification.DEFAULT_VIBRATE);
            }
            try { nm.notify(id == null ? 1 : id.hashCode(), b.build()); } catch (SecurityException ignored) {}
            return;
        }
        boolean silent = quiet && !imp; // trong giờ dạy: chỉ rung, không tự bật
        PendingIntent open = Rem.openPi(c, text, id == null ? "x" : id, quiet);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, silent ? Rem.CH_IM : Rem.CH_VIEC) : new Notification.Builder(c);
        b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle(silent ? "Mimi nhắc việc (đang giờ dạy)" : "Mimi nhắc việc").setContentText(text)
         .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(open);
        if (Build.VERSION.SDK_INT >= 21) b.setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PUBLIC);
        if (id != null) {
            b.addAction(new Notification.Action.Builder(null, "Đã biết", act(c, ACK, text, id, sn)).build());
            if (sn < 3) b.addAction(new Notification.Action.Builder(null, "Nhắc lại sau 5 phút", act(c, SNZ, text, id, sn)).build());
        }
        if (!silent) {
            b.setFullScreenIntent(open, true);
            if (Build.VERSION.SDK_INT < 26) { b.setPriority(Notification.PRIORITY_MAX); b.setDefaults(Notification.DEFAULT_ALL); }
        } else if (Build.VERSION.SDK_INT < 26) { b.setDefaults(Notification.DEFAULT_VIBRATE); }
        try { nm.notify(id == null ? 2 : id.hashCode(), b.build()); } catch (SecurityException ignored) {}
        if (!silent) { // tự mở Mimi nếu máy cho phép hiển thị trên ứng dụng khác
            try {
                if (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c)) {
                    Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    i.putExtra("nhac", text); i.putExtra("nid", id); i.putExtra("quiet", quiet);
                    c.startActivity(i);
                }
            } catch (Exception ignored) {}
        }
    }
}
