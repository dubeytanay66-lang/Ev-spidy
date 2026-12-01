// Capacitor configuration for packaging EV-SPIDY into an installable Android APK
const config = {
  appId: 'com.evspidy.assistant',
  appName: 'EV-SPIDY',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#070709',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#EF4444',
    },
  },
};

export default config;
