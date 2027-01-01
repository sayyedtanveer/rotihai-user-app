import type {ExpoConfig,ConfigContext} from 'expo/config';
const original = ({config}:ConfigContext):ExpoConfig=>({
 ...config,name:config.name||'RotiHai',slug:config.slug||'rotihai-user',
 extra:{...config.extra,...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID?{eas:{projectId:process.env.EXPO_PUBLIC_EAS_PROJECT_ID}}:{})},
 android:{...config.android,...(process.env.GOOGLE_MAPS_ANDROID_API_KEY?{config:{...config.android?.config,googleMaps:{apiKey:process.env.GOOGLE_MAPS_ANDROID_API_KEY}}}:{}),...(process.env.GOOGLE_SERVICES_JSON?{googleServicesFile:process.env.GOOGLE_SERVICES_JSON}:{})},
 ios:{...config.ios,...(process.env.IOS_BUNDLE_IDENTIFIER?{bundleIdentifier:process.env.IOS_BUNDLE_IDENTIFIER}:{})},
});


const qaId = 'com.anonymous.rotihaiuser.qa';
export default (ctx:ConfigContext):ExpoConfig => {
  const profile = process.env.EAS_BUILD_PROFILE;
  const qa = process.env.EXPO_PUBLIC_APP_ENV === 'qa';
  if (profile && ['qa','qa-testflight'].includes(profile) !== qa) throw Error('QA profile mismatch');
  if (!qa) return original(ctx);
  if (process.env.EXPO_PUBLIC_API_BASE_URL !== 'https://rotihai-main-uzjl.onrender.com' ||
      process.env.EXPO_PUBLIC_WEB_BASE_URL !== 'https://rotihai-qa-frontend.onrender.com' ||
      process.env.EXPO_PUBLIC_WS_BASE_URL !== 'wss://rotihai-main-uzjl.onrender.com') throw Error('Invalid QA origins');
  const base = ctx.config;
  const googleServicesFile = process.env.QA_GOOGLE_SERVICES_FILE;
  if (googleServicesFile) {
    const file = JSON.parse(require('node:fs').readFileSync(googleServicesFile,'utf8'));
    if (!file.client?.some((c:any)=>c.client_info?.android_client_info?.package_name===qaId)) throw Error('QA Firebase package mismatch');
  }
  return {...base,name:'RotiHai QA',scheme:'rotihai-customer-qa',
    slug:'roti',owner:'rotihai-users-team',extra:{...base.extra,eas:{projectId:'ec76de4c-fc93-4f3d-9dde-4dbf90765b20'}},
    android:{...base.android,package:qaId,googleServicesFile},
    ios:{...base.ios,bundleIdentifier:qaId},
    plugins: [...(base.plugins ?? []), './plugins/withWorkDatabaseKeep.cjs', './plugins/withAndroidLaunchWithoutIcon.cjs'],
    runtimeVersion: 'qa-customer-native-3',
    updates: {
      enabled: true,
      url: 'https://u.expo.dev/ec76de4c-fc93-4f3d-9dde-4dbf90765b20',
      requestHeaders: { 'expo-channel-name': 'qa' },
      fallbackToCacheTimeout: 0
    }
  };
};
