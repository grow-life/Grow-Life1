package health.growlife.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String CARE_ALERTS_CHANNEL_ID = "growlife_care_alerts";
    private static final int LIGHT_CANVAS_COLOR = Color.parseColor("#F5F8F6");
    private static final int DARK_CANVAS_COLOR = Color.parseColor("#070B12");

    private int lastSafeTopPx = 0;
    private int lastSafeBottomPx = 0;
    private int lastSafeLeftPx = 0;
    private int lastSafeRightPx = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ClinicianBackgroundGpsPlugin.class);
        ensureCareNotificationChannel();
        super.onCreate(savedInstanceState);
        configureEdgeToEdgeWindow();
        configureWebViewForSmoothness();
        attachSafeAreaInsetBridge();
    }

    @Override
    public void onResume() {
        super.onResume();
        configureEdgeToEdgeWindow();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setBackgroundColor(
                isNightModeActive() ? DARK_CANVAS_COLOR : LIGHT_CANVAS_COLOR
            );
            pushSafeAreaCssVars(this.bridge.getWebView());
        }
    }

    @Override
    public void onConfigurationChanged(@NonNull Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        configureEdgeToEdgeWindow();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setBackgroundColor(
                isNightModeActive() ? DARK_CANVAS_COLOR : LIGHT_CANVAS_COLOR
            );
            pushSafeAreaCssVars(this.bridge.getWebView());
        }
    }

    private boolean isNightModeActive() {
        int uiMode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return uiMode == Configuration.UI_MODE_NIGHT_YES;
    }

    private void configureEdgeToEdgeWindow() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        boolean isNight = isNightModeActive();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        View decorView = window.getDecorView();
        decorView.setBackgroundColor(isNight ? DARK_CANVAS_COLOR : LIGHT_CANVAS_COLOR);
        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(window, decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(!isNight);
            insetsController.setAppearanceLightNavigationBars(!isNight);
        }
    }

    private void attachSafeAreaInsetBridge() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        View decorView = window.getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decorView, (view, windowInsets) -> {
            Insets systemBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());

            float density = getResources().getDisplayMetrics().density;
            if (density <= 0f) {
                density = 1f;
            }
            lastSafeTopPx = Math.max(0, Math.round(systemBars.top / density));
            lastSafeBottomPx = Math.max(0, Math.round(systemBars.bottom / density));
            lastSafeLeftPx = Math.max(0, Math.round(systemBars.left / density));
            lastSafeRightPx = Math.max(0, Math.round(systemBars.right / density));

            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                // Keep focused inputs smoothly visible above the soft keyboard in edge-to-edge mode
                int imeBottomPadding = Math.max(0, ime.bottom - systemBars.bottom);
                if (webView.getPaddingBottom() != imeBottomPadding) {
                    webView.setPadding(0, 0, 0, imeBottomPadding);
                }
                pushSafeAreaCssVars(webView);
            }
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(decorView);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.postDelayed(() -> pushSafeAreaCssVars(webView), 350L);
            webView.postDelayed(() -> pushSafeAreaCssVars(webView), 1200L);
        }
    }

    private void pushSafeAreaCssVars(WebView webView) {
        final String js =
            "try{var r=document.documentElement.style;" +
            "r.setProperty('--grow-life-safe-top','" + lastSafeTopPx + "px');" +
            "r.setProperty('--grow-life-safe-bottom','" + lastSafeBottomPx + "px');" +
            "r.setProperty('--grow-life-safe-left','" + lastSafeLeftPx + "px');" +
            "r.setProperty('--grow-life-safe-right','" + lastSafeRightPx + "px');" +
            "}catch(e){}";
        webView.post(() -> {
            try {
                webView.evaluateJavascript(js, null);
            } catch (RuntimeException ignored) {
                // Ignore if WebView is being destroyed
            }
        });
    }

    private void configureWebViewForSmoothness() {
        if (this.bridge == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        if (webView == null) {
            return;
        }

        // Match native launch canvas immediately so WebView cold-start never flashes white
        webView.setBackgroundColor(isNightModeActive() ? DARK_CANVAS_COLOR : LIGHT_CANVAS_COLOR);

        // Prevent sluggish WebView overscroll stretch artifacts on budget Android devices
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setFocusableInTouchMode(true);
        // NOTE: Do NOT force View.LAYER_TYPE_HARDWARE on the WebView itself — the Activity already
        // enables hardware acceleration, and an explicit offscreen WebView layer causes flickering
        // frames and high VRAM usage during smooth scrolling, keyboard resize, and video playback.

        WebSettings settings = webView.getSettings();
        // Prevent Android system font size from double-scaling on top of the app's Reading Scale / Elder Mode
        settings.setTextZoom(100);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setOffscreenPreRaster(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
    }

    private void ensureCareNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }
        NotificationChannel existing = manager.getNotificationChannel(CARE_ALERTS_CHANNEL_ID);
        if (existing != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
            CARE_ALERTS_CHANNEL_ID,
            "Grow-Life Care & Dose Alerts",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription(
            "Medication dose reminders, doorstep clinician arrivals, and patient-clinician chat alerts."
        );
        channel.enableLights(true);
        channel.setLightColor(Color.parseColor("#059669"));
        channel.enableVibration(true);
        manager.createNotificationChannel(channel);
    }
}
