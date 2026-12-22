import {deliveryAreaSelection} from './deliveryAreaSelection';
import {provisionalContact} from './provisionalContact';
import {pendingPayment} from './pendingPayment';
import {checkoutAddress} from './checkoutState';
import {forgetCachedProfile} from '../api/offlineCache';
import * as SecureStore from 'expo-secure-store';
import { sharedUsbTestMode } from '../api/apiBase';
const KEY = sharedUsbTestMode ? 'rotihai.customer.usb-pilot.access-token' : 'rotihai.customer.access-token';
export const customerSession = {
  read: () => SecureStore.getItemAsync(KEY),
  save: (token: string) => SecureStore.setItemAsync(KEY, token),
  forget: async () => { await SecureStore.deleteItemAsync(KEY); await forgetCachedProfile(); },
  clear: async () => {await SecureStore.deleteItemAsync(KEY);if(sharedUsbTestMode){await forgetCachedProfile();return;}await Promise.all([deliveryAreaSelection.clear(),forgetCachedProfile(),provisionalContact.clear(),pendingPayment.clear('guest'),checkoutAddress.clear('guest')]);},
};

const OTP_DEVICE_KEY = sharedUsbTestMode ? 'rotihai.customer.usb-pilot.otp-device' : 'rotihai.customer.otp-device';
export async function customerOtpDeviceHeaders() {
  let device = await SecureStore.getItemAsync(OTP_DEVICE_KEY);
  if (!device) {
    device = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    await SecureStore.setItemAsync(OTP_DEVICE_KEY, device);
  }
  return { 'X-RotiHai-Device': device };
}
