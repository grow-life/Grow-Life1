package health.growlife.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Foreground Android location service for verified clinicians and ambulance units.
 * Keeps transmitting live GPS coordinates to the Grow-Life server when the app
 * is minimized or the device screen is locked during an active home visit.
 */
public class ClinicianBackgroundLocationService extends Service implements LocationListener {

    public static final String CHANNEL_ID = "growlife_live_gps";
    public static final int NOTIFICATION_ID = 4207;

    public static final String ACTION_START = "health.growlife.app.action.START_BG_GPS";
    public static final String ACTION_STOP = "health.growlife.app.action.STOP_BG_GPS";
    public static final String ACTION_LOCATION_BROADCAST = "health.growlife.app.action.BG_GPS_UPDATE";

    public static final String EXTRA_STAFF_ID = "staffId";
    public static final String EXTRA_AUTH_TOKEN = "authToken";
    public static final String EXTRA_SERVER_BASE_URL = "serverBaseUrl";
    public static final String EXTRA_VISIT_ID = "visitId";
    public static final String EXTRA_PATIENT_NAME = "patientName";
    public static final String EXTRA_STATUS_LABEL = "statusLabel";
    public static final String EXTRA_TARGET_LAT = "targetLat";
    public static final String EXTRA_TARGET_LNG = "targetLng";
    public static final String EXTRA_INTERVAL_MS = "intervalMs";

    private static final String PREFS_NAME = "growlife_bg_gps_prefs";
    private static final long DEFAULT_MIN_TIME_MS = 5000L;
    private static final float MIN_DISTANCE_METERS = 12f;
    private static final long WAKE_LOCK_TIMEOUT_MS = 4L * 60L * 60L * 1000L;

    private LocationManager locationManager;
    private PowerManager.WakeLock wakeLock;
    private ExecutorService networkExecutor;

    private String staffId = "";
    private String authToken = "";
    private String serverBaseUrl = "";
    private String visitId = "";
    private String patientName = "";
    private String statusLabel = "En route to patient home";
    private boolean hasTargetCoords = false;
    private double targetLat = 0.0;
    private double targetLng = 0.0;
    private long minIntervalMs = DEFAULT_MIN_TIME_MS;
    private long lastUploadElapsedMs = 0L;
    private boolean listenersAttached = false;

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        networkExecutor = Executors.newSingleThreadExecutor();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            clearActiveSession();
            stopLocationUpdates();
            releaseWakeLock();
            stopForegroundCompat();
            broadcastStateChange(false, null);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent != null) {
            loadFromIntentAndPersist(intent);
        } else {
            restorePersistedSession();
        }

        if (staffId.isEmpty() || authToken.isEmpty() || serverBaseUrl.isEmpty()) {
            clearActiveSession();
            stopSelf();
            return START_NOT_STICKY;
        }

        try {
            startForegroundWithType(buildNotification("Sharing live GPS in background so patient sees real-time ETA."));
        } catch (SecurityException | IllegalStateException e) {
            broadcastStateChange(false, "Open Grow-Life in the foreground to start live background GPS.");
            clearActiveSession();
            stopSelf();
            return START_NOT_STICKY;
        }
        acquireWakeLock();
        startLocationUpdates();
        broadcastStateChange(true, null);

        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        stopLocationUpdates();
        releaseWakeLock();
        if (networkExecutor != null) {
            networkExecutor.shutdownNow();
            networkExecutor = null;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onLocationChanged(@NonNull Location location) {
        long now = android.os.SystemClock.elapsedRealtime();
        if (lastUploadElapsedMs > 0L && (now - lastUploadElapsedMs) < Math.max(3500L, minIntervalMs - 1000L)) {
            return;
        }
        lastUploadElapsedMs = now;
        handleFreshLocation(location);
    }

    @Override
    public void onProviderEnabled(@NonNull String provider) {
        // Handled cleanly by active LocationListener
    }

    @Override
    public void onProviderDisabled(@NonNull String provider) {
        // Keep secondary provider active
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {
        // Deprecated in API 29, required for backwards compatibility on API 23-28
    }

    private void loadFromIntentAndPersist(Intent intent) {
        String nextStaffId = safeTrim(intent.getStringExtra(EXTRA_STAFF_ID));
        String nextToken = safeTrim(intent.getStringExtra(EXTRA_AUTH_TOKEN));
        String nextBaseUrl = safeTrim(intent.getStringExtra(EXTRA_SERVER_BASE_URL));
        if (!nextStaffId.isEmpty()) staffId = nextStaffId;
        if (!nextToken.isEmpty()) authToken = nextToken;
        if (!nextBaseUrl.isEmpty()) serverBaseUrl = trimTrailingSlash(nextBaseUrl);

        visitId = safeTrim(intent.getStringExtra(EXTRA_VISIT_ID));
        patientName = safeTrim(intent.getStringExtra(EXTRA_PATIENT_NAME));
        String nextLabel = safeTrim(intent.getStringExtra(EXTRA_STATUS_LABEL));
        if (!nextLabel.isEmpty()) statusLabel = nextLabel;

        hasTargetCoords = intent.hasExtra(EXTRA_TARGET_LAT) && intent.hasExtra(EXTRA_TARGET_LNG);
        if (hasTargetCoords) {
            targetLat = intent.getDoubleExtra(EXTRA_TARGET_LAT, 0.0);
            targetLng = intent.getDoubleExtra(EXTRA_TARGET_LNG, 0.0);
        }
        minIntervalMs = Math.max(4000L, intent.getLongExtra(EXTRA_INTERVAL_MS, DEFAULT_MIN_TIME_MS));

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        editor.putBoolean("active", true);
        editor.putString("staffId", staffId);
        editor.putString("authToken", authToken);
        editor.putString("serverBaseUrl", serverBaseUrl);
        editor.putString("visitId", visitId);
        editor.putString("patientName", patientName);
        editor.putString("statusLabel", statusLabel);
        editor.putBoolean("hasTargetCoords", hasTargetCoords);
        editor.putLong("targetLatBits", Double.doubleToRawLongBits(targetLat));
        editor.putLong("targetLngBits", Double.doubleToRawLongBits(targetLng));
        editor.putLong("intervalMs", minIntervalMs);
        editor.apply();
    }

    private static double readDoubleCompat(SharedPreferences prefs, String bitsKey, String legacyFloatKey) {
        if (prefs.contains(bitsKey)) {
            return Double.longBitsToDouble(prefs.getLong(bitsKey, 0L));
        }
        return prefs.getFloat(legacyFloatKey, 0f);
    }

    private void restorePersistedSession() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean("active", false)) return;
        staffId = safeTrim(prefs.getString("staffId", ""));
        authToken = safeTrim(prefs.getString("authToken", ""));
        serverBaseUrl = safeTrim(prefs.getString("serverBaseUrl", ""));
        visitId = safeTrim(prefs.getString("visitId", ""));
        patientName = safeTrim(prefs.getString("patientName", ""));
        statusLabel = safeTrim(prefs.getString("statusLabel", "En route to patient home"));
        hasTargetCoords = prefs.getBoolean("hasTargetCoords", false);
        targetLat = readDoubleCompat(prefs, "targetLatBits", "targetLat");
        targetLng = readDoubleCompat(prefs, "targetLngBits", "targetLng");
        minIntervalMs = Math.max(4000L, prefs.getLong("intervalMs", DEFAULT_MIN_TIME_MS));
    }

    private void clearActiveSession() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit().putBoolean("active", false).remove("authToken").apply();
    }

    private void startLocationUpdates() {
        if (locationManager == null) return;
        boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;

        if (!hasFine && !hasCoarse) {
            broadcastStateChange(false, "Location permission revoked on device.");
            clearActiveSession();
            stopSelf();
            return;
        }

        if (listenersAttached) return;

        int attachedCount = 0;
        try {
            if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                try {
                    locationManager.requestLocationUpdates(
                            LocationManager.GPS_PROVIDER,
                            minIntervalMs,
                            MIN_DISTANCE_METERS,
                            this,
                            Looper.getMainLooper()
                    );
                    attachedCount++;
                } catch (IllegalArgumentException ignored) {
                    // Provider unavailable on this device
                }
            }
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                try {
                    locationManager.requestLocationUpdates(
                            LocationManager.NETWORK_PROVIDER,
                            minIntervalMs,
                            MIN_DISTANCE_METERS,
                            this,
                            Looper.getMainLooper()
                    );
                    attachedCount++;
                } catch (IllegalArgumentException ignored) {
                    // Provider unavailable on this device
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    && locationManager.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
                try {
                    locationManager.requestLocationUpdates(
                            LocationManager.FUSED_PROVIDER,
                            minIntervalMs,
                            MIN_DISTANCE_METERS,
                            this,
                            Looper.getMainLooper()
                    );
                    attachedCount++;
                } catch (IllegalArgumentException ignored) {
                    // Fused provider unavailable on this device
                }
            }
            listenersAttached = attachedCount > 0;

            Location cachedGps = null;
            Location cachedNet = null;
            try {
                cachedGps = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            } catch (IllegalArgumentException | SecurityException ignored) {
                // Ignore unavailable provider
            }
            try {
                cachedNet = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
            } catch (IllegalArgumentException | SecurityException ignored) {
                // Ignore unavailable provider
            }
            Location bestCached = pickNewerBetterLocation(cachedGps, cachedNet);
            if (bestCached != null && (System.currentTimeMillis() - bestCached.getTime()) < 120_000L) {
                lastUploadElapsedMs = android.os.SystemClock.elapsedRealtime();
                handleFreshLocation(bestCached);
            }
        } catch (SecurityException sec) {
            broadcastStateChange(false, "Unable to read GPS in background: missing permission.");
            clearActiveSession();
            stopSelf();
        }
    }

    private void stopLocationUpdates() {
        if (locationManager != null && listenersAttached) {
            try {
                locationManager.removeUpdates(this);
            } catch (SecurityException ignored) {
                // Ignore if permissions revoked
            }
            listenersAttached = false;
        }
    }

    private void handleFreshLocation(Location location) {
        final double lat = Math.round(location.getLatitude() * 100000.0) / 100000.0;
        final double lng = Math.round(location.getLongitude() * 100000.0) / 100000.0;

        int speedKmh = 22;
        if (location.hasSpeed() && location.getSpeed() > 0.4f) {
            speedKmh = Math.max(4, Math.min(110, Math.round(location.getSpeed() * 3.6f)));
        }
        int headingDeg = 45;
        if (location.hasBearing()) {
            headingDeg = Math.max(0, Math.min(360, Math.round(location.getBearing())));
        }

        double distanceKm = 0.0;
        int etaMinutes = 6;
        if (hasTargetCoords) {
            distanceKm = computeRoadKm(lat, lng, targetLat, targetLng);
            double effectiveKmh = Math.max(16.0, speedKmh);
            etaMinutes = Math.max(1, Math.min(180, (int) Math.round((distanceKm / effectiveKmh) * 60.0)));
        }

        final String liveLabel = hasTargetCoords
                ? (etaMinutes <= 2
                    ? "Arriving at " + (!patientName.isEmpty() ? patientName : "patient") + "'s doorstep"
                    : "En route" + (!patientName.isEmpty() ? " to " + patientName : "") + " · " + distanceKm + " km away")
                : statusLabel;

        final int finalEta = etaMinutes;
        final int finalSpeed = speedKmh;
        final int finalHeading = headingDeg;
        final double finalDistanceKm = distanceKm;
        final String nowIso = isoUtcNow();

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        int count = prefs.getInt("updateCount", 0) + 1;
        prefs.edit()
                .putLong("lastLatBits", Double.doubleToRawLongBits(lat))
                .putLong("lastLngBits", Double.doubleToRawLongBits(lng))
                .putInt("lastEta", finalEta)
                .putString("lastUpdatedAt", nowIso)
                .putInt("updateCount", count)
                .apply();

        String notifSubtitle = hasTargetCoords
                ? String.format(Locale.US, "%.1f km left · ~%d min ETA · Active in background", finalDistanceKm, finalEta)
                : String.format(Locale.US, "Live GPS active · %d updates sent", count);
        updateNotification(notifSubtitle);

        Intent broadcast = new Intent(ACTION_LOCATION_BROADCAST);
        broadcast.setPackage(getPackageName());
        broadcast.putExtra("active", true);
        broadcast.putExtra("staffId", staffId);
        broadcast.putExtra("visitId", visitId);
        broadcast.putExtra("lat", lat);
        broadcast.putExtra("lng", lng);
        broadcast.putExtra("etaMinutes", finalEta);
        broadcast.putExtra("speedKmh", finalSpeed);
        broadcast.putExtra("headingDeg", finalHeading);
        broadcast.putExtra("statusLabel", liveLabel);
        broadcast.putExtra("updatedAt", nowIso);
        broadcast.putExtra("updateCount", count);
        sendBroadcast(broadcast);

        if (networkExecutor != null && !networkExecutor.isShutdown()) {
            networkExecutor.execute(() -> postLocationToServer(lat, lng, finalEta, finalSpeed, finalHeading, liveLabel));
        }
    }

    private void postLocationToServer(
            double lat,
            double lng,
            int etaMinutes,
            int speedKmh,
            int headingDeg,
            String liveLabel
    ) {
        if (serverBaseUrl.isEmpty() || staffId.isEmpty() || authToken.isEmpty()) return;
        HttpURLConnection conn = null;
        try {
            String safeStaffId = java.net.URLEncoder.encode(staffId, "UTF-8");
            URL url = new URL(serverBaseUrl + "/api/staff/" + safeStaffId + "/location");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(7000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Authorization", "Bearer " + authToken);

            JSONObject body = new JSONObject();
            body.put("lat", lat);
            body.put("lng", lng);
            body.put("etaMinutes", etaMinutes);
            body.put("speedKmh", speedKmh);
            body.put("headingDeg", headingDeg);
            body.put("statusLabel", liveLabel);

            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
                os.flush();
            }
            conn.getResponseCode();
        } catch (Exception ignored) {
            // Keep service alive cleanly on transient road tunnel / cellular drop
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void broadcastStateChange(boolean active, @Nullable String errorMessage) {
        Intent broadcast = new Intent(ACTION_LOCATION_BROADCAST);
        broadcast.setPackage(getPackageName());
        broadcast.putExtra("active", active);
        broadcast.putExtra("staffId", staffId);
        broadcast.putExtra("visitId", visitId);
        if (errorMessage != null) {
            broadcast.putExtra("error", errorMessage);
        }
        sendBroadcast(broadcast);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Clinician Live Navigation GPS",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Keeps live arrival GPS active for your patient while navigating or minimized.");
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification(String contentText) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPending = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                        : PendingIntent.FLAG_UPDATE_CURRENT
        );

        Intent stopIntent = new Intent(this, ClinicianBackgroundLocationService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(
                this,
                1,
                stopIntent,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                        : PendingIntent.FLAG_UPDATE_CURRENT
        );

        String title = !patientName.isEmpty()
                ? "Grow-Life Live GPS · To " + patientName
                : "Grow-Life Clinician Live GPS Active";

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(title)
                .setContentText(contentText)
                .setSmallIcon(R.drawable.ic_stat_growlife)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(contentPending)
                .addAction(0, "Stop GPS", stopPending)
                .build();
    }

    private void startForegroundWithType(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void updateNotification(String contentText) {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            try {
                manager.notify(NOTIFICATION_ID, buildNotification(contentText));
            } catch (SecurityException | RuntimeException ignored) {
                // Ignore if POST_NOTIFICATIONS is revoked on Android 13+
            }
        }
    }

    private void stopForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
    }

    private void acquireWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GrowLife::ClinicianBgGpsWakeLock");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (RuntimeException ignored) {
                // Ignore unbalanced release if already timed out
            }
        }
        wakeLock = null;
    }

    public static Bundle getStatusSnapshot(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        Bundle b = new Bundle();
        b.putBoolean("active", prefs.getBoolean("active", false));
        b.putString("staffId", prefs.getString("staffId", ""));
        b.putString("visitId", prefs.getString("visitId", ""));
        b.putString("patientName", prefs.getString("patientName", ""));
        b.putDouble("lastLat", readDoubleCompat(prefs, "lastLatBits", "lastLat"));
        b.putDouble("lastLng", readDoubleCompat(prefs, "lastLngBits", "lastLng"));
        b.putInt("lastEta", prefs.getInt("lastEta", 0));
        b.putString("lastUpdatedAt", prefs.getString("lastUpdatedAt", ""));
        b.putInt("updateCount", prefs.getInt("updateCount", 0));
        return b;
    }

    private static Location pickNewerBetterLocation(@Nullable Location a, @Nullable Location b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.getTime() >= b.getTime() ? a : b;
    }

    private static double computeRoadKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double h = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        double straightKm = 2.0 * 6371.0 * Math.asin(Math.sqrt(h));
        return Math.max(0.2, Math.round(straightKm * 1.25 * 100.0) / 100.0);
    }

    private static String isoUtcNow() {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return fmt.format(new Date());
    }

    private static String safeTrim(@Nullable String val) {
        return val == null ? "" : val.trim();
    }

    private static String trimTrailingSlash(String url) {
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        return url;
    }
}
