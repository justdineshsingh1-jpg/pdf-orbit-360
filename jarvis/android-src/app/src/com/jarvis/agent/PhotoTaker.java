package com.jarvis.agent;

import android.content.ContentValues;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageFormat;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.*;
import android.media.Image;
import android.media.ImageReader;
import android.net.Uri;
import android.os.Handler;
import android.os.HandlerThread;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;
import android.view.Surface;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.Arrays;

/** Takes a photo without the user pressing a shutter: short offscreen preview so exposure settles, then a still capture saved to Pictures/JARVIS. */
public class PhotoTaker {
    interface Done { void done(String json); }

    static void take(Context ctx, boolean front, int delayMs, Done cb) {
        HandlerThread ht = new HandlerThread("jarvis-cam"); ht.start();
        Handler h = new Handler(ht.getLooper());
        final boolean[] finished = {false};
        final Done once = j -> { synchronized (finished) { if (finished[0]) return; finished[0] = true; } cb.done(j); h.postDelayed(ht::quitSafely, 500); };
        h.post(() -> {
            try {
                CameraManager cm = (CameraManager) ctx.getSystemService(Context.CAMERA_SERVICE);
                String camId = null; CameraCharacteristics cc = null;
                for (String id : cm.getCameraIdList()) {
                    CameraCharacteristics c = cm.getCameraCharacteristics(id);
                    Integer f = c.get(CameraCharacteristics.LENS_FACING);
                    if (f != null && f == (front ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK)) { camId = id; cc = c; break; }
                }
                if (camId == null) { once.done(err("No " + (front ? "front" : "back") + " camera")); return; }
                Size[] sizes = cc.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP).getOutputSizes(ImageFormat.JPEG);
                Size best = sizes[0];
                for (Size s : sizes) if ((long) s.getWidth() * s.getHeight() <= 12_500_000L && (long) s.getWidth() * s.getHeight() > (long) best.getWidth() * best.getHeight() || (long) best.getWidth() * best.getHeight() > 12_500_000L) best = s;
                final int sensor = cc.get(CameraCharacteristics.SENSOR_ORIENTATION);
                final ImageReader reader = ImageReader.newInstance(best.getWidth(), best.getHeight(), ImageFormat.JPEG, 2);
                final SurfaceTexture st = new SurfaceTexture(10); st.setDefaultBufferSize(640, 480);
                final Surface prev = new Surface(st);
                cm.openCamera(camId, new CameraDevice.StateCallback() {
                    @Override public void onOpened(CameraDevice cam) {
                        reader.setOnImageAvailableListener(r -> {
                            try (Image img = r.acquireLatestImage()) {
                                if (img == null) return;
                                ByteBuffer bb = img.getPlanes()[0].getBuffer(); byte[] jpg = new byte[bb.remaining()]; bb.get(jpg);
                                once.done(save(ctx, jpg));
                            } catch (Exception e) { once.done(err(e.getMessage())); }
                            finally { try { cam.close(); } catch (Exception ignored) {} reader.close(); prev.release(); st.release(); }
                        }, h);
                        try {
                            cam.createCaptureSession(Arrays.asList(prev, reader.getSurface()), new CameraCaptureSession.StateCallback() {
                                @Override public void onConfigured(CameraCaptureSession s) {
                                    try {
                                        CaptureRequest.Builder pb = cam.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                        pb.addTarget(prev);
                                        pb.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                        pb.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
                                        s.setRepeatingRequest(pb.build(), null, h);
                                        h.postDelayed(() -> {
                                            try {
                                                CaptureRequest.Builder cb2 = cam.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
                                                cb2.addTarget(reader.getSurface());
                                                cb2.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                                cb2.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
                                                cb2.set(CaptureRequest.JPEG_ORIENTATION, sensor);
                                                cb2.set(CaptureRequest.JPEG_QUALITY, (byte) 92);
                                                s.capture(cb2.build(), null, h);
                                            } catch (Exception e) { once.done(err(e.getMessage())); try { cam.close(); } catch (Exception ignored) {} }
                                        }, Math.max(1200, delayMs));
                                    } catch (Exception e) { once.done(err(e.getMessage())); cam.close(); }
                                }
                                @Override public void onConfigureFailed(CameraCaptureSession s) { once.done(err("Camera setup failed")); cam.close(); }
                            }, h);
                        } catch (Exception e) { once.done(err(e.getMessage())); cam.close(); }
                    }
                    @Override public void onDisconnected(CameraDevice cam) { cam.close(); once.done(err("Camera disconnected (another app may be using it)")); }
                    @Override public void onError(CameraDevice cam, int e) { cam.close(); once.done(err("Camera error " + e + " (close the camera app and try again)")); }
                }, h);
                h.postDelayed(() -> once.done(err("Camera timed out")), 15000 + delayMs);
            } catch (SecurityException se) { once.done(err("Camera permission is needed")); }
            catch (Exception e) { once.done(err(e.getMessage())); }
        });
    }

    static String save(Context ctx, byte[] jpg) throws Exception {
        String name = "JARVIS_" + new java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.US).format(new java.util.Date()) + ".jpg";
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/JARVIS");
        Uri uri = ctx.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        try (OutputStream os = ctx.getContentResolver().openOutputStream(uri)) { os.write(jpg); }
        BitmapFactory.Options o = new BitmapFactory.Options(); o.inSampleSize = 8;
        Bitmap b = BitmapFactory.decodeByteArray(jpg, 0, jpg.length, o);
        String thumb = "";
        if (b != null) { ByteArrayOutputStream bo = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, 70, bo); thumb = "data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP); }
        return new JSONObject().put("ok", true).put("file", "Pictures/JARVIS/" + name).put("uri", uri.toString()).put("thumb", thumb).toString();
    }
    static String err(String m) { try { return new JSONObject().put("ok", false).put("error", String.valueOf(m)).toString(); } catch (Exception e) { return "{\"ok\":false}"; } }
}
