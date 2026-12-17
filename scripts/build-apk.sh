#!/usr/bin/env bash
set -e

echo "=== [1/6] Preparing Android Project Structure ==="
BUILD_DIR="/tmp/android-apk-build"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/src/com/thiboost/app"
mkdir -p "$BUILD_DIR/res/layout"
mkdir -p "$BUILD_DIR/res/values"
mkdir -p "$BUILD_DIR/res/drawable"
mkdir -p "$BUILD_DIR/res/mipmap-hdpi"
mkdir -p "$BUILD_DIR/assets"
mkdir -p "$BUILD_DIR/bin"
mkdir -p "public/downloads"

ANDROID_JAR="/usr/lib/android-sdk/platforms/android-23/android.jar"

# 1. Write AndroidManifest.xml
cat << 'EOF' > "$BUILD_DIR/AndroidManifest.xml"
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.thiboost.app"
    android:versionCode="104"
    android:versionName="1.0.4">

    <uses-sdk
        android:minSdkVersion="21"
        android:targetSdkVersion="33" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <application
        android:label="@string/app_name"
        android:icon="@drawable/ic_launcher"
        android:theme="@android:style/Theme.NoTitleBar.Fullscreen"
        android:hardwareAccelerated="true"
        android:allowBackup="true"
        android:usesCleartextTraffic="true">
        <activity
            android:name=".MainActivity"
            android:label="@string/app_name"
            android:configChanges="orientation|keyboardHidden|screenSize"
            android:windowSoftInputMode="adjustResize"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
EOF

# 2. Write strings.xml
cat << 'EOF' > "$BUILD_DIR/res/values/strings.xml"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">ThiBoost NP</string>
    <string name="loading">Chargement de ThiBoost NP...</string>
</resources>
EOF

# 3. Copy app icon and convert to PNG for AAPT
if [ -f "src/assets/images/brand_gold_logo_1787306713059.jpg" ]; then
    convert "src/assets/images/brand_gold_logo_1787306713059.jpg" -resize 192x192 "$BUILD_DIR/res/drawable/ic_launcher.png"
else
    convert -size 192x192 xc:"#D97706" -fill white -gravity center -pointsize 72 -annotate +0+0 "TB" "$BUILD_DIR/res/drawable/ic_launcher.png"
fi

# 4. Write native MainActivity.java with robust full-screen webview
cat << 'EOF' > "$BUILD_DIR/src/com/thiboost/app/MainActivity.java"
package com.thiboost.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.graphics.Bitmap;

public class MainActivity extends Activity {
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN,
            WindowManager.LayoutParams.FLAG_FULLSCREEN
        );

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0F172A); // Slate 900

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUserAgentString(settings.getUserAgentString() + " ThiBoostApp/1.0.4 Android");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                view.loadUrl(url);
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient());

        // Enable cookies and session persistence
        android.webkit.CookieManager.getInstance().setAcceptCookie(true);
        if (android.os.Build.VERSION.SDK_INT >= 21) {
            android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        }

        // Load ThiBoost production web application URL
        String targetUrl = "__TARGET_APP_URL__";
        webView.loadUrl(targetUrl);

        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
EOF

TARGET_APP_URL="${TARGET_APP_URL:-https://ais-dev-wwyyq5stjijvxb3swumvjp-354000600251.europe-west2.run.app}"
echo "Target Application URL configured for APK: $TARGET_APP_URL"
sed -i "s|__TARGET_APP_URL__|$TARGET_APP_URL|g" "$BUILD_DIR/src/com/thiboost/app/MainActivity.java"

if ! command -v javac &> /dev/null; then
    echo "[INFO] javac not present in container environment. Running Python APK Repackager & Signer..."
    python3 scripts/repackage_apk.py
    echo "SUCCESS: APK successfully patched and signed at public/downloads/thiboost-app.apk"
    exit 0
fi

echo "=== [2/6] Compiling Java classes ==="
javac -source 8 -target 8 -encoding UTF-8 \
    -cp "$ANDROID_JAR" \
    -d "$BUILD_DIR/bin" \
    "$BUILD_DIR/src/com/thiboost/app/MainActivity.java"

echo "=== [3/6] Generating Dalvik DEX file ==="
dalvik-exchange --dex --output="$BUILD_DIR/bin/classes.dex" "$BUILD_DIR/bin"

echo "=== [4/6] Packaging Resources with AAPT ==="
aapt package -f -m \
    -M "$BUILD_DIR/AndroidManifest.xml" \
    -S "$BUILD_DIR/res" \
    -I "$ANDROID_JAR" \
    -F "$BUILD_DIR/bin/unaligned.apk"

# Add classes.dex to the APK zip
cd "$BUILD_DIR/bin"
jar uf unaligned.apk classes.dex
cd - > /dev/null

echo "=== [5/6] Aligning with zipalign ==="
zipalign -f -p 4 "$BUILD_DIR/bin/unaligned.apk" "$BUILD_DIR/bin/aligned.apk"

echo "=== [6/6] Generating Keystore & Signing APK ==="
KEYSTORE="$BUILD_DIR/thiboost-release.jks"
keytool -genkey -v \
    -keystore "$KEYSTORE" \
    -alias thiboost \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "thiboost2026" \
    -keypass "thiboost2026" \
    -dname "CN=ThiBoost NP, OU=Mobile, O=ThiBoost, L=Douala, ST=Littoral, C=CM"

apksigner sign \
    --ks "$KEYSTORE" \
    --ks-key-alias thiboost \
    --ks-pass pass:thiboost2026 \
    --key-pass pass:thiboost2026 \
    --out "public/downloads/thiboost-app.apk" \
    "$BUILD_DIR/bin/aligned.apk"

echo "=== Verifying APK Signature ==="
apksigner verify "public/downloads/thiboost-app.apk"

echo "SUCCESS: APK Generated at public/downloads/thiboost-app.apk"
ls -lh "public/downloads/thiboost-app.apk"
