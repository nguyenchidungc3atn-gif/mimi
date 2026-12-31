package vn.anthanh3.mimi;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Chỗ tạm cho một ảnh phiếu vừa chụp: máy ảnh ghi vào, trang Mimi đọc ra. Không mở cho ứng dụng khác. */
public class PhotoProvider extends ContentProvider {
    static File file(Context c) { return new File(c.getCacheDir(), "phieu.jpg"); }
    static Uri uri(Context c) { return Uri.parse("content://" + c.getPackageName() + ".anh/phieu.jpg"); }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return "image/jpeg"; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!"/phieu.jpg".equals(u.getPath())) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri u, String[] proj, String sel, String[] args, String sort) {
        String[] cols = proj != null ? proj : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(cols, 1);
        Object[] v = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) v[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? "phieu.jpg" : OpenableColumns.SIZE.equals(cols[i]) ? (Object) file(getContext()).length() : null;
        c.addRow(v);
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
