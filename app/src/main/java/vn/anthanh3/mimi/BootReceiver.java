package vn.anthanh3.mimi;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Mở máy lại thì đặt lại các lời nhắc lịch dạy và thông báo "Chạm để gọi Mimi" (LockNoti). */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        String a = in.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || "android.intent.action.MY_PACKAGE_REPLACED".equals(a)) { Rem.reschedule(c); if (LockNoti.on(c)) LockNoti.show(c); }
    }
}
