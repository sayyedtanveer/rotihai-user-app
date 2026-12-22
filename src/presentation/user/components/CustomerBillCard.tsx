import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CheckoutTaxes } from '../../../core/api/checkoutTaxContract';
import { customerTaxDisclosure } from '../../../core/api/customerTaxDisclosure';
import type { QuoteBill } from '../../../application/user/cart/billingQuote';
import { savedMoney, type SavedBillRow } from '../../../application/user/orders/orderPresentation';
import { theme as t } from '../theme/theme';

function Line({ label, paise, detail = false, total = false }: {
  label: string; paise: number | undefined; detail?: boolean; total?: boolean;
}) {
  return <View style={styles.row}>
    <Text style={[styles.label, detail && styles.detailText, total && styles.totalText]}>{label}</Text>
    <Text style={[styles.value, detail && styles.detailText, total && styles.totalText]}>{savedMoney(paise)}</Text>
  </View>;
}

export function receiptChargeRows(bill: QuoteBill): SavedBillRow[] {
  return [
    { label: 'Item Total', paise: bill.subtotalPaise },
    { label: 'Delivery Fee', paise: bill.deliveryFeePaise },
    { label: 'Platform Fee', paise: bill.platformFeePaise },
    { label: 'Coupon discount', paise: -bill.discountPaise },
    { label: 'Checkout savings', paise: -bill.bonusCreditPaise },
    { label: 'Wallet credit', paise: -bill.walletCreditPaise },
  ].filter((row, index) => index < 2 || row.paise !== 0);
}

const chargeLabels: Record<string, string> = {
  'Item subtotal': 'Item Total',
  'Delivery fee': 'Delivery Fee',
  'Platform fee': 'Platform Fee',
  'Checkout bonus': 'Checkout savings',
};

export function CustomerBillCard({ rows, tax, total, totalLabel = 'To Pay' }: {
  rows: SavedBillRow[]; tax?: CheckoutTaxes; total: number | undefined; totalLabel?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const gst = customerTaxDisclosure(tax);
  const amount = gst && (gst.additionalPaise > 0 ? '+' + savedMoney(gst.additionalPaise) : 'Included');

  return <View style={styles.card} testID="customer-bill-card">
    <Text accessibilityRole="header" style={styles.heading}>Bill details</Text>
    {rows.length > 0 && <View style={styles.charges}>
      {rows.map(row => <Line key={row.label} label={chargeLabels[row.label] ?? row.label} paise={row.paise}/>)}
    </View>}
    {gst && <View style={styles.tax}>
      <Pressable
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        onPress={() => setExpanded(value => !value)}
        accessibilityRole="button"
        accessibilityLabel={`GST and Other Charges, ${amount}. ${expanded ? 'Hide' : 'View'} tax breakdown`}
        accessibilityState={{ expanded }}
        testID="customer-tax-toggle"
      >
        <View style={styles.toggleCopy}>
          <Text style={styles.toggleTitle}>GST &amp; Other Charges</Text>
          <Text style={styles.caption}>{expanded ? 'Hide tax breakdown' : 'View tax breakdown'}</Text>
        </View>
        <Text style={styles.value}>{amount}</Text>
        <View accessible={false} style={[styles.chevron, expanded && styles.chevronUp]}/>
      </Pressable>
      {expanded && <View style={styles.breakdown}>
        {gst.additionalPaise > 0 && <View style={styles.charges}>
          <Line label="Additional GST payable" paise={gst.additionalPaise}/>
          <View style={styles.taxLines}>
            {gst.additional.map(line => <Line key={line.id} label={line.label} paise={line.paise} detail/>)}
          </View>
        </View>}
        {gst.included.map(line => <Line key={line.id} label={`${line.label} (included in price)`} paise={line.paise} detail/>)}
        <View style={styles.accounted}>
          <Line label="Total GST accounted for" paise={gst.totalPaise}/>
        </View>
      </View>}
    </View>}
    <View style={styles.total}><Line label={totalLabel} paise={total} total/></View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fffdfa', borderRadius: 16, borderWidth: 1, borderColor: '#efdece', padding: 12, gap: 10 },
  heading: { fontFamily: t.bold, color: t.ink, fontSize: 16 },
  charges: { gap: 5 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  label: { flex: 1, color: t.ink, fontSize: 13, fontFamily: t.medium },
  value: { color: t.ink, fontSize: 13, fontFamily: t.bold, fontVariant: ['tabular-nums'] },
  tax: { borderRadius: 12, borderWidth: 1, borderColor: '#ead5bf', backgroundColor: '#fcf2e6', overflow: 'hidden' },
  toggle: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7 },
  pressed: { backgroundColor: '#f7e6d2' },
  toggleCopy: { flex: 1, gap: 2 },
  toggleTitle: { color: t.ink, fontFamily: t.bold, fontSize: 12 },
  caption: { color: t.muted, fontSize: 11, lineHeight: 15, fontFamily: t.font },
  chevron: { width: 6, height: 6, borderRightWidth: 1.5, borderBottomWidth: 1.5, borderColor: t.ink, transform: [{ rotate: '45deg' }] },
  chevronUp: { transform: [{ rotate: '225deg' }] },
  breakdown: { borderTopWidth: 1, borderColor: '#ead5bf', padding: 10, gap: 7 },
  taxLines: { paddingLeft: 7, gap: 4 },
  detailText: { color: t.muted, fontSize: 11, fontFamily: t.medium },
  accounted: { borderTopWidth: 1, borderColor: '#ead5bf', paddingTop: 7 },
  total: { borderRadius: 10, backgroundColor: '#f6ebdc', paddingHorizontal: 10, paddingVertical: 9 },
  totalText: { fontSize: 16, color: t.ink, fontFamily: t.bold },
});
