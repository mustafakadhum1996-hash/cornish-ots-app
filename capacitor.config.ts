import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cornishstore.ots',
  appName: 'Cornish OTS',
  webDir: 'dist',
  android: {
    backgroundColor: '#080b11',
  },
  plugins: {
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'native',
    },
  },
};

export default config;
