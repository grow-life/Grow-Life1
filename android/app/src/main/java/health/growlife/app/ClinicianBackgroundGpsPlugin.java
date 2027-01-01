package health.growlife.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Capacitor bridge exposing Android Foreground Location Service controls
 * to the Grow-Life Clinician & Ambulance Dispatch UI.
 */
@CapacitorPlugin(
        name = "ClinicianBackgroundGps",
        permissions = {
                @Permission(
                        strings = {
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                        },
                        alias = "location"
                ),
                @Permission(
                        strings = { Manifest.permission.POST_NOTIFICATIONS },
                        alias = "notifications"
                )
        }
)
public class ClinicianBackgroundGpsPlugin extends Plugin {

    private BroadcastReceiver locationReceiver;

    @Override
    public void load() {
        super.load();
        locationReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                JSObject payload = new JSObject();
                payload.put("active", intent.getBooleanExtra("active", false));
                payload.put("staffId", intent.getStringExtra("staffId"));
                payload.put("visitId", intent.getStringExtra("visitId"));
                if (intent.hasExtra("lat") && intent.hasExtra("lng")) {
                    payload.put("lat", intent.getDoubleExtra("lat", 0.0));
                    payload.put("lng", intent.getDoubleExtra("lng", 0.0));
                    payload.put("etaMinutes", intent.getIntExtra("etaMinutes", 6));
                    payload.put("speedKmh", intent.getIntExtra("speedKmh", 22));
                    payload.put("headingDeg", intent.getIntExtra("headingDeg", 45));
                    payload.put("statusLabel", intent.getStringExtra("statusLabel"));
                    payload.put("updatedAt", intent.getStringExtra("updatedAt"));
                    payload.put("updateCount", intent.getIntExtra("updateCount", 0));
                }
                if (intent.hasExtra("error")) {
                    payload.put("error", intent.getStringExtra("error"));
                }
                notifyListeners("locationUpdate", payload);
            }
        };
        IntentFilter filter = new IntentFilter(ClinicianBackgroundLocationService.ACTION_LOCATION_BROADCAST);
        ContextCompat.registerReceiver(
                getContext(),
                locationReceiver,
                filter,
                ContextCompat.RECEIVER_NOT_EXPORTED
        );
    }

    @Override
    protected void handleOnDestroy() {
        if (locationReceiver != null) {
            try {
                getContext().unregisterReceiver(locationReceiver);
            } catch (IllegalArgumentException ignored) {
                // Already unregistered
            }
            locationReceiver = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void startTracking(PluginCall call) {
        String staffId = call.getString("staffId", "");
        String authToken = call.getString("authToken", "");
        String serverBaseUrl = call.getString("serverBaseUrl", "");

        if (staffId == null || staffId.trim().isEmpty()
                || authToken == null || authToken.trim().isEmpty()
                || serverBaseUrl == null || (!serverBaseUrl.startsWith("https://") && !serverBaseUrl.startsWith("http://"))) {
            call.reject("staffId, authToken, and valid serverBaseUrl are required to start background GPS.");
            return;
        }

        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "onLocationPermissionResult");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED) {
            // Request notification permission so foreground service status bar notification is visible on Android 13+
            requestPermissionForAlias("notifications", call, "onNotificationPermissionResult");
            return;
        }

        launchForegroundService(call);
    }

    @PermissionCallback
    private void onLocationPermissionResult(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Location permission is required for live clinician tracking.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "onNotificationPermissionResult");
            return;
        }
        launchForegroundService(call);
    }

    @PermissionCallback
    private void onNotificationPermissionResult(PluginCall call) {
        // Android allows starting the location foreground service even if notifications were denied,
        // so proceed cleanly once location permission is granted.
        launchForegroundService(call);
    }

    private void launchForegroundService(PluginCall call) {
        Intent serviceIntent = new Intent(getContext(), ClinicianBackgroundLocationService.class);
        serviceIntent.setAction(ClinicianBackgroundLocationService.ACTION_START);
        serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_STAFF_ID, call.getString("staffId", "").trim());
        serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_AUTH_TOKEN, call.getString("authToken", "").trim());
        serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_SERVER_BASE_URL, call.getString("serverBaseUrl", "").trim());
        serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_VISIT_ID, call.getString("visitId", ""));
        serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_PATIENT_NAME, call.getString("patientName", ""));
        serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_STATUS_LABEL, call.getString("statusLabel", "En route to patient home"));

        Double targetLat = call.getDouble("targetLat");
        Double targetLng = call.getDouble("targetLng");
        if (targetLat != null && targetLng != null) {
            serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_TARGET_LAT, targetLat);
            serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_TARGET_LNG, targetLng);
        }
        Integer intervalMs = call.getInt("intervalMs", 5000);
        serviceIntent.putExtra(ClinicianBackgroundLocationService.EXTRA_INTERVAL_MS, intervalMs != null ? intervalMs.longValue() : 5000L);

        try {
            ContextCompat.startForegroundService(getContext(), serviceIntent);
        } catch (SecurityException | IllegalStateException err) {
            call.reject("Unable to start live background GPS right now. Keep Grow-Life open and verify Location permission.", err);
            return;
        }

        JSObject res = new JSObject();
        res.put("active", true);
        res.put("foregroundService", true);
        res.put("backgroundPermissionGranted", isBackgroundLocationGranted());
        call.resolve(res);
    }

    @PluginMethod
    public void stopTracking(PluginCall call) {
        Intent stopIntent = new Intent(getContext(), ClinicianBackgroundLocationService.class);
        stopIntent.setAction(ClinicianBackgroundLocationService.ACTION_STOP);
        try {
            getContext().startService(stopIntent);
        } catch (IllegalStateException ignored) {
            getContext().stopService(new Intent(getContext(), ClinicianBackgroundLocationService.class));
        }
        JSObject res = new JSObject();
        res.put("active", false);
        call.resolve(res);
    }

    @PluginMethod
    public void getTrackingStatus(PluginCall call) {
        Bundle snap = ClinicianBackgroundLocationService.getStatusSnapshot(getContext());
        JSObject res = new JSObject();
        res.put("active", snap.getBoolean("active", false));
        res.put("staffId", snap.getString("staffId", ""));
        res.put("visitId", snap.getString("visitId", ""));
        res.put("patientName", snap.getString("patientName", ""));
        res.put("lastLat", snap.getDouble("lastLat", 0.0));
        res.put("lastLng", snap.getDouble("lastLng", 0.0));
        res.put("lastEta", snap.getInt("lastEta", 0));
        res.put("lastUpdatedAt", snap.getString("lastUpdatedAt", ""));
        res.put("updateCount", snap.getInt("updateCount", 0));
        res.put("foregroundPermissionGranted", getPermissionState("location") == PermissionState.GRANTED);
        res.put("backgroundPermissionGranted", isBackgroundLocationGranted());
        call.resolve(res);
    }

    @PluginMethod
    public void requestBackgroundPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || isBackgroundLocationGranted()) {
            JSObject res = new JSObject();
            res.put("granted", true);
            res.put("openedSettings", false);
            call.resolve(res);
            return;
        }

        // Android 11+ (API 30+) requires opening App Settings so user can select "Allow all the time".
        boolean opened = false;
        try {
            Intent settingsIntent = new Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getContext().getPackageName(), null)
            );
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(settingsIntent);
            opened = true;
        } catch (ActivityNotFoundException | SecurityException ignored) {
            opened = false;
        }

        JSObject res = new JSObject();
        res.put("granted", false);
        res.put("openedSettings", opened);
        call.resolve(res);
    }

    private boolean isBackgroundLocationGranted() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return getPermissionState("location") == PermissionState.GRANTED;
        }
        return ContextCompat.checkSelfPermission(
                getContext(),
                Manifest.permission.ACCESS_BACKGROUND_LOCATION
        ) == PackageManager.PERMISSION_GRANTED;
    }
}
