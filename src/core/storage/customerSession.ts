import {deliveryAreaSelection} from './deliveryAreaSelection';
import {provisionalContact} from './provisionalContact';
import {pendingPayment} from './pendingPayment';
import {checkoutAddress} from './checkoutState';
import {forgetCachedProfile} from '../api/offlineCache';
import * as SecureStore from 'expo-secure-store';
const KEY = 'rotihai.customer.access-token';
// Stable per-install rate-limit label. It is never used as authentication.
export async function customerOtpDeviceHeaders() {
  const key = 'rotihai.customer.otp-device';
  let device = await SecureStore.getItemAsync(key);
  if (!device) {
    device = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    await SecureStore.setItemAsync(key, device);
  }
  return { 'X-RotiHai-Device': device };
}
export const customerSession = {
  read: () => SecureStore.getItemAsync(KEY),
  save: (token: string) => SecureStore.setItemAsync(KEY, token),
  clear: async () => {await SecureStore.deleteItemAsync(KEY);await Promise.all([deliveryAreaSelection.clear(),forgetCachedProfile(),provisionalContact.clear(),pendingPayment.clear('guest'),checkoutAddress.clear('guest')]);},
};
