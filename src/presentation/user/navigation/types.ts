import { useNavigation, type NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
export type Tabs = { Home: undefined; Subscriptions: undefined; Referrals: undefined; Orders: undefined; Account: undefined };
export type Routes = {
  Tabs: NavigatorScreenParams<Tabs> | undefined; Catalog: { chefId?: string; categoryId?: string; title?: string; vegetarian?: boolean };
  Product: { id: string; craving?: { revision:number; variantIds:string[]; labels:string[] } }; Checkout: { cartKey: string }; Payment: { id: string; kind: 'order' | 'subscription'; amount?: number };
  OrderDetails: { id: string; paymentAcknowledged?: boolean }; SubscriptionDetails: { id: string }; Subscribe: { planId: string };
  CustomSubscription: undefined; Profile: undefined; Wallet: undefined; Explore: { focusSearch?: boolean } | undefined;
  Recovery: undefined; Notifications: undefined; Address: {checkoutCartKey?:string}|undefined; Privacy: undefined;
  Cart: undefined; DeliveryArea: undefined;
};
export const useAppNavigation = () => useNavigation<NativeStackNavigationProp<Routes>>();

