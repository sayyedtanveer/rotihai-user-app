import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Address, CartItem, Chef } from '../../../core/api/models';
import { cartEstimateAdjustments, currentCartEstimate, quotedCartLine, type CartEstimate } from '../../../core/api/customerCartEstimate';
import { requireConnection } from '../../../core/api/connectivity';
import { useCustomer } from '../../../core/providers/CustomerProvider';
import { useDeliveryArea } from '../../../core/location/DeliveryAreaProvider';
import { useCart } from '../../../application/user/cart/CartProvider';
import { checkoutQuoteInput, checkoutQuoteQuery } from '../../../application/user/cart/billingQuote';
import { basketDestination } from '../../../application/user/cart/checkoutJourney';
import { cartFulfillment, cartLinePrices, money, validateAddress } from '../../../application/user/cart/cartRules';
import { cartSignature } from '../../../application/user/payments/paymentRules';
import { cartItemIssue } from '../../../application/user/catalog/menuRules';
import { restoreCartItems } from '../../../application/user/cart/restoreCart';
import { savedMoney } from '../../../application/user/orders/orderPresentation';
import { useAppNavigation } from '../navigation/types';
import { useDiscovery } from '../hooks/useDiscovery';
import { Body, Button, Empty, ErrorView, Field, Heading, Loading, Page, Photo, QuantityControl, currency } from '../components/UI';
import { Icon } from '../components/BrandUI';
import { theme as t } from '../theme/theme';

type Basket = ReturnType<typeof useCart>['groups'][number];

function PriceRow({ label, paise, strong = false, savings = false }: {
  label: string; paise: number; strong?: boolean; savings?: boolean;
}) {
  return <View style={styles.priceRow}>
    <Text style={[styles.info, styles.grow, strong && styles.bold, savings && styles.savings]}>{label}</Text>
    <Text style={[styles.info, styles.bold, savings && styles.savings]}>{savedMoney(paise)}</Text>
  </View>;
}

function CartCheckout({ disabled, loading, onPress }: { disabled: boolean; loading: boolean; onPress: () => void }) {
  return <Button title={loading ? 'Checking availability…' : 'Continue to Checkout'} disabled={disabled} onPress={onPress} />;
}

function CartBasket({ group, discovery, estimateAddress, unavailable, issues, refreshing, onRefresh, onCheckout, checkoutDisabled, showCheckout }: {
  group: Basket; discovery: ReturnType<typeof useDiscovery>; estimateAddress: Address | null;
  unavailable: boolean; issues: ReturnType<typeof cartItemIssue>[]; refreshing: boolean; onRefresh: () => void;
  onCheckout: () => void; checkoutDisabled: boolean; showCheckout: boolean;
}) {
  const cart = useCart();
  const nav = useAppNavigation();
  const { request, user } = useCustomer();
  const [instructions, setInstructions] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [estimateOpen, setEstimateOpen] = useState(false);
  const [, setExpiryTick] = useState(0);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const canEstimate = !!estimateAddress && !unavailable;
  const query = useQuery({
    ...checkoutQuoteQuery(user.id, request, checkoutQuoteInput(group.chefId, group.items, estimateAddress)),
    enabled: canEstimate, retry: false, refetchInterval: 60_000,
  });
  const quote: CartEstimate | undefined = canEstimate ? query.data : undefined;
  const expiresAt = quote?.expiresAt;
  useEffect(() => {
    const remaining = Date.parse(expiresAt ?? '') - Date.now();
    if (!(remaining > 0)) return;
    const timer = setTimeout(() => setExpiryTick(value => value + 1), remaining);
    return () => clearTimeout(timer);
  }, [expiresAt]);
  const estimate = query.isError ? undefined : currentCartEstimate(quote);
  const lines = cartLinePrices(group.items.map(item => {
    const fresh = discovery.dishes.find(product => product.id === item.id);
    return fresh && Object.hasOwn(fresh, 'offer') ? { ...item, offer: fresh.offer } : item;
  }));
  const foodSubtotal = money(lines.reduce((sum, line) => sum + line.total, 0));
  const originalTotal = money(group.items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const savings = estimate?.productSavingsPaise ?? Math.max(0, Math.round((originalTotal - foodSubtotal) * 100));
  const estimateRows = estimate ? cartEstimateAdjustments(estimate) : [];

  function change(item: CartItem, quantity: number) {
    try { cart.quantity(item.key, quantity); setQuantityError(null); }
    catch (error) { setQuantityError((error as Error).message); }
  }

  function clearBasket() {
    Alert.alert('Clear this basket?', group.chefName, [
      { text: 'Keep basket', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => cart.clear(group.key) },
    ]);
  }

  return <View style={styles.basket}>
    <View style={styles.basketHeader}>
      <View style={styles.grow}><Heading>{group.chefName}</Heading><Text style={styles.meta}>{group.categoryName}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel={'Add more from ' + group.chefName}
        onPress={() => nav.navigate('Catalog', { chefId: group.chefId, categoryId: group.categoryId, title: group.chefName })}
        style={styles.action}><Text style={styles.link}>Add more</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Basket options" accessibilityState={{ expanded: actionsOpen }}
        onPress={() => setActionsOpen(open => !open)} style={styles.options}><Text style={styles.optionsText}>···</Text></Pressable>
    </View>
    {actionsOpen && <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={refreshing} onPress={onRefresh} style={styles.action}>
        <Text style={styles.link}>{refreshing ? 'Refreshing…' : 'Refresh prices & availability'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={clearBasket} style={styles.action}><Text style={styles.meta}>Clear basket</Text></Pressable>
    </View>}
    {cartFulfillment(group.items).mixed && <Body muted>Instant and preorder-only dishes need separate checkouts.</Body>}
    {group.items.map((item, index) => {
      const line = quotedCartLine(estimate, item);
      const title = item.variantName ? item.name + ', ' + item.variantName : item.name;
      const editing = instructions === item.key;
      return <View key={item.key} style={styles.item}>
        <View style={styles.itemRow}>
          {item.image && <View style={styles.photo}><Photo uri={item.image} height={34} style={{ borderRadius: 8 }} /></View>}
          <View style={styles.grow}>
            <Text style={styles.itemName}>{item.name}</Text>
            {!!item.variantName && <Text style={styles.meta}>{item.variantName}</Text>}
            <Text style={styles.meta}>{currency(line?.price ?? item.price)} each</Text>
            {!!lines[index].label && <Text style={[styles.meta, styles.savings]}>{lines[index].label}</Text>}
          </View>
          <View style={styles.lineControls}>
            <QuantityControl compact label={title} quantity={item.quantity} disabled={!!issues[index]}
              onMinus={() => change(item, item.quantity - 1)} onPlus={() => change(item, item.quantity + 1)} />
            <Text style={styles.lineTotal}>{line ? savedMoney(line.lineTotalPaise) : currency(lines[index].total)}</Text>
          </View>
        </View>
        {!!issues[index] && !discovery.loading && <Text style={styles.problem}>{issues[index]} · Remove this dish or change your area.</Text>}
        <View style={styles.noteRow}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: editing }}
            accessibilityLabel={(editing ? 'Close' : item.specialInstructions?.trim() ? 'Edit' : 'Add') + ' cooking instructions for ' + title}
            onPress={() => setInstructions(editing ? null : item.key)} style={[styles.action, styles.grow, styles.noteTrigger]}>
            <View style={styles.noteIcon}><Icon name="orders" size={14} color={t.primary} /></View>
            <Text numberOfLines={1} style={[styles.meta, styles.grow]}>{editing ? 'Cooking instructions' : item.specialInstructions?.trim() || 'Add cooking instructions'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + title} onPress={() => change(item, 0)}
            style={styles.action}><Text style={styles.meta}>Remove</Text></Pressable>
        </View>
        {editing && <View style={styles.noteEditor}>
          <Field label="Note for the kitchen" multiline value={item.specialInstructions || ''} maxLength={300}
            onChangeText={text => cart.instructions(item.key, text)} />
          <Pressable accessibilityRole="button" onPress={() => setInstructions(null)} style={[styles.action, styles.done]}>
            <Text style={styles.link}>Done</Text>
          </Pressable>
        </View>}
      </View>;
    })}
    <ErrorView error={quantityError} />
    <View style={styles.summary} testID="cart-price-summary">
      <PriceRow label="Food subtotal" paise={estimate?.bill.subtotalPaise ?? Math.round(foodSubtotal * 100)} strong />
      {savings > 0 && <PriceRow label="Item savings included" paise={savings} savings />}
      {estimate && <PriceRow label="Estimated delivery fee" paise={estimate.bill.deliveryFeePaise} />}
      {estimate && <PriceRow label="Estimated total" paise={estimate.bill.payablePaise} strong />}
      {estimateRows.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: estimateOpen }}
        onPress={() => setEstimateOpen(open => !open)} style={[styles.action, styles.noteTrigger]} testID="cart-estimate-toggle">
        <Text style={styles.link}>{estimateOpen ? 'Hide estimate' : 'View estimate'}</Text><Icon name={estimateOpen ? 'down' : 'chevron'} size={14} color={t.primary} />
      </Pressable>}
      {estimateOpen && estimateRows.map(({ label, paise }) => <PriceRow key={label} label={label} paise={paise} />)}
      {canEstimate && query.isFetching && !quote && <Text accessibilityLiveRegion="polite" style={styles.meta}>Checking delivery and taxes…</Text>}
      <Text accessibilityLiveRegion="polite" style={styles.meta}>{canEstimate && query.isError ? 'Estimate unavailable. ' :
        quote && !estimate ? 'Estimate expired. ' : ''}Delivery and taxes are confirmed at checkout.</Text>
      {canEstimate && !query.isFetching && (query.isError || (quote && !estimate)) &&
        <Pressable accessibilityRole="button" onPress={() => void query.refetch()} style={styles.action}>
          <Text style={styles.link}>Retry estimate</Text>
        </Pressable>}
    </View>
    {showCheckout && <CartCheckout disabled={checkoutDisabled} loading={discovery.loading} onPress={onCheckout} />}
  </View>;
}

export function CartScreen() {
  const cart = useCart(), nav = useAppNavigation(), discovery = useDiscovery(), { area } = useDeliveryArea();
  const { deliveryAddress, request, user } = useCustomer(), client = useQueryClient();
  const matchingAddress = deliveryAddress && (!area || deliveryAddress.pincode === area.pincode) ? deliveryAddress : null;
  const estimateAddress = matchingAddress?.locationConfirmed === true && !validateAddress(matchingAddress) ? matchingAddress : null;
  const location = matchingAddress || area;
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState('');
  const refreshLock = useRef(false), latestItems = useRef(cart.items);
  latestItems.current = cart.items;

  async function refreshBasket(group: Basket) {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(group.key);
    setError(null);
    const original = cartSignature(cart.items);
    try {
      await requireConnection();
      const fresh = <T,>(path: string) => request<T>(path, undefined, 'GET', { 'X-RotiHai-Require-Fresh': '1' });
      if (!location) throw new Error('Choose your delivery area first.');
      const chefs = await fresh<Chef[]>('/api/chefs/by-location?latitude=' + location.latitude + '&longitude=' + location.longitude);
      const restored = await restoreCartItems(group, fresh, { serviceableChefIds: chefs.map(chef => chef.id) });
      if (cartSignature(latestItems.current) !== original) throw new Error('Your basket changed while refreshing. Please try again.');
      cart.restore(restored);
      void discovery.refresh();
    } catch (error) { setError((error as Error).message); }
    finally { refreshLock.current = false; setRefreshing(''); }
  }

  function checkout(group: Basket) {
    const next = basketDestination(group.key, matchingAddress);
    if (next.name === 'Address') nav.navigate('Address', next.params);
    else {
      if (matchingAddress) void client.prefetchQuery(checkoutQuoteQuery(user.id, request, checkoutQuoteInput(group.chefId, group.items, matchingAddress)));
      nav.navigate('Checkout', next.params);
    }
  }

  if (!cart.ready) return <Loading />;
  const baskets = cart.groups.map(group => {
    const mode = cartFulfillment(group.items);
    const issues = group.items.map(item => cartItemIssue(item, discovery.dishes, discovery.kitchens, mode.preorder));
    const unavailable = mode.mixed || issues.some(Boolean);
    return { group, issues, unavailable, disabled: !!refreshing || discovery.loading || !!discovery.error || unavailable };
  });
  const single = baskets.length === 1 ? baskets[0] : undefined;
  return <Page dense footer={single && <SafeAreaView edges={['bottom']} style={styles.footer}>
    <View style={styles.footerInner}>
      <CartCheckout disabled={single.disabled} loading={discovery.loading} onPress={() => checkout(single.group)} />
    </View>
  </SafeAreaView>}>
    <ErrorView error={error || cart.error} />
    {baskets.length === 0 ? <>
      <Empty title="Your cart is empty" subtitle="Add dishes from a nearby kitchen." />
      <Button title="Keep browsing" onPress={() => nav.navigate('Tabs', { screen: 'Home' })} />
    </> : <>
      <Pressable accessibilityRole="button" accessibilityLabel="Change delivery area" onPress={() => nav.navigate('DeliveryArea')} style={styles.address}>
        <Icon name="pin" size={16} color={t.primary} />
        <View style={styles.grow}><Text style={styles.link}>{estimateAddress ? estimateAddress.area : area?.area || 'Choose your delivery area'}</Text>
          {!estimateAddress && <Text style={styles.meta}>Confirm your address at checkout</Text>}
        </View>
        <Icon name="chevron" size={15} color={t.muted} />
      </Pressable>
      {baskets.length > 1 && <Body muted>Check out separately for each basket.</Body>}
      {baskets.map(({ group, issues, unavailable, disabled }) => <CartBasket key={group.key} group={group}
        issues={issues} unavailable={unavailable} estimateAddress={estimateAddress} discovery={discovery}
        refreshing={refreshing === group.key} onRefresh={() => void refreshBasket(group)}
        checkoutDisabled={disabled} onCheckout={() => checkout(group)} showCheckout={!single} />)}
      <ErrorView error={discovery.error} retry={() => void discovery.refresh()} />
    </>}
  </Page>;
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  address: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 8, paddingHorizontal: 8 },
  basket: { paddingHorizontal: 10, borderTopWidth: 1, borderColor: t.border, borderRadius: 12, backgroundColor: '#fffdfa' },
  basketHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  action: { minHeight: 44, paddingHorizontal: 5, justifyContent: 'center', alignSelf: 'flex-start' },
  options: { width: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  optionsText: { fontFamily: t.bold, fontSize: 19, color: t.ink },
  item: { paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  photo: { width: 34, marginTop: 2 },
  itemName: { fontFamily: t.semibold, color: t.ink, fontSize: 13, lineHeight: 18 },
  lineControls: { alignItems: 'flex-end', gap: 2 },
  lineTotal: { fontFamily: t.bold, color: t.ink, fontSize: 13, fontVariant: ['tabular-nums'] },
  meta: { fontFamily: t.font, color: t.muted, fontSize: 11, lineHeight: 16 },
  info: { fontFamily: t.font, color: t.ink, fontSize: 13, lineHeight: 18 },
  bold: { fontFamily: t.semibold, fontVariant: ['tabular-nums'] },
  savings: { color: t.success },
  link: { fontFamily: t.semibold, color: t.primary, fontSize: 12 },
  problem: { fontFamily: t.medium, color: t.danger, fontSize: 11, lineHeight: 16 },
  noteRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  noteTrigger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 5 },
  noteIcon: { width: 23, height: 23, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f6e9d8' },
  noteEditor: { paddingBottom: 4 },
  done: { alignSelf: 'flex-end' },
  summary: { paddingVertical: 10, borderTopWidth: 1, borderColor: t.border, gap: 4 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  footer: { borderTopWidth: 1, borderColor: t.border, backgroundColor: t.bg },
  footerInner: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8 },
});
