package io.github.proinversio.giny;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;

/** La línia del guany, amb degradat a sota i un punt al valor d'ara. */
final class Grafic {
    static Bitmap dibuixa(double[] v, int w, int h, float dp, int color) {
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(b); double min = v[0], max = v[0];
        for (double x : v) { min = Math.min(min, x); max = Math.max(max, x); }
        double rang = Math.max(max - min, .01); float dalt = 7 * dp, baix = h - 6 * dp, dreta = w - 16 * dp; Path l = new Path(); float x = 0, y = 0;
        for (int i = 0; i < v.length; i++) { x = dreta * i / (v.length - 1); y = (float) (baix - (v[i] - min) / rang * (baix - dalt)); if (i == 0) l.moveTo(x, y); else l.lineTo(x, y); }
        Path a = new Path(l); a.lineTo(x, h); a.lineTo(0, h); a.close();
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setShader(new LinearGradient(0, dalt, 0, h, (color & 0xFFFFFF) | 0x55000000, color & 0xFFFFFF, Shader.TileMode.CLAMP)); c.drawPath(a, p);
        p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setColor(color); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.2f * dp); p.setStrokeJoin(Paint.Join.ROUND); p.setStrokeCap(Paint.Cap.ROUND); c.drawPath(l, p);
        p.setStyle(Paint.Style.FILL); c.drawCircle(x, y, 4.2f * dp, p); return b;
    }
}
