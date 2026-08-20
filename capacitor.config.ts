import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.jaymesoares.calibrary',
  appName: 'Calibrary',
  webDir: 'dist',
  plugins: {
    // Patches window.fetch/XMLHttpRequest to route through native (OkHttp)
    // networking instead of the WebView's own network stack — CORS is a
    // browser-engine concept, so native requests bypass it entirely. This
    // is why opdsCalibreClient's proxied() helper skips the app's own
    // /proxy relay on native platforms (Capacitor.isNativePlatform()):
    // there's no bundled server/index.mjs on-device to relay through, and
    // with this enabled there's no CORS problem to relay around anyway.
    // https://capacitorjs.com/docs/apis/http
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
