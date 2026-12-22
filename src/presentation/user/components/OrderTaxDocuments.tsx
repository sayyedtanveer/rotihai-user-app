import React, { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as storage from 'expo-file-system/legacy';
import { customerDocumentLabel, customerRefundTotal, orderDocumentFilename, type CustomerOrderDocument, type CustomerOrderDocuments } from '../../../core/api/customerOrderDocuments';
import { savedMoney } from '../../../application/user/orders/orderPresentation';
import { validatedApiOrigin } from '../../../core/api/apiBase';
import { useCustomer } from '../../../core/providers/CustomerProvider';
import { Body, Button, Card, ErrorView, Heading } from './UI';
import { theme as t } from '../theme/theme';

export function OrderTaxDocuments({ orderId, savedOffline = false, historicalRefundPaise }: {
  orderId: string; savedOffline?: boolean; historicalRefundPaise?: number;
}) {
  const { request, token, user } = useCustomer();
  const [busy, setBusy] = useState<string>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState<Error>();
  const endpoint = '/api/orders/' + encodeURIComponent(orderId) + '/business-invoices';
  const available = !!token && user.id !== 'guest' && ['android', 'ios'].includes(Platform.OS);

  const documents = useQuery({
    queryKey: ['customer', user.id, 'compact-order-documents', orderId],
    enabled: available && !savedOffline,
    retry: false, staleTime: 0, gcTime: 0,
    queryFn: () => request<CustomerOrderDocuments>(
      endpoint + '?view=compact', undefined, 'GET', { 'X-RotiHai-Require-Fresh': '1' },
    ),
  });

  async function save(document: CustomerOrderDocument) {
    if (busy) return;
    setBusy(document.id);
    setMessage('');
    setError(undefined);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let file: File | undefined;
    let destination: string | undefined;
    try {
      const base = validatedApiOrigin(process.env.EXPO_PUBLIC_API_BASE_URL, __DEV__);
      const response = await fetch(base + endpoint + '/' + encodeURIComponent(document.id) + '/pdf', {
        method: 'GET', signal: controller.signal, redirect: 'error',
        headers: { Authorization: 'Bearer ' + token, 'Cache-Control': 'no-store' },
      });
      if (!response.ok || !response.headers.get('Content-Type')?.toLowerCase().startsWith('application/pdf')) throw new Error();
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > 10 * 1024 * 1024 || [37, 80, 68, 70, 45].some((value, index) => bytes[index] !== value)) throw new Error();

      const filename = orderDocumentFilename(response.headers.get('Content-Disposition'), document.kind);
      file = new File(Paths.cache, Date.now() + '-' + filename);
      file.write(bytes);
      if (Platform.OS === 'android') {
        const folder = await storage.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!folder.granted) return;
        destination = await storage.StorageAccessFramework.createFileAsync(folder.directoryUri, filename, 'application/pdf');
        const base64 = await storage.readAsStringAsync(file.uri, { encoding: storage.EncodingType.Base64 });
        await storage.StorageAccessFramework.writeAsStringAsync(destination, base64, { encoding: storage.EncodingType.Base64 });
        setMessage('PDF saved to the selected folder.');
      } else {
        await Share.share({ url: file.uri, title: filename });
      }
    } catch {
      if (destination) await storage.deleteAsync(destination, { idempotent: true }).catch(() => undefined);
      setError(new Error('Could not download the document. Try again.'));
    } finally {
      clearTimeout(timer);
      if (file?.exists) {
        try { file.delete(); } catch { /* The private cache file is replaceable. */ }
      }
      setBusy(undefined);
    }
  }

  const rows = available && !savedOffline ? documents.data?.rows ?? [] : [];
  const refund = available && !savedOffline ? customerRefundTotal(documents.data, historicalRefundPaise) : 0;
  const hasInvoice = rows.some(document => document.kind === 'customer');
  const status = savedOffline ? 'Connect to view your invoice.'
    : !available ? 'Sign in to view your invoice.'
    : documents.isPending ? 'Checking invoice availability…'
    : documents.isError ? 'Invoice and adjustment documents are temporarily unavailable.'
    : !hasInvoice ? 'Invoice not yet available.' : '';

  return <Card>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Heading>Bill &amp; Invoice</Heading>
      {available && !savedOffline && documents.data?.testMode &&
        <Text style={{ fontFamily: t.semibold, fontSize: 10, color: t.primary }}>TEST MODE</Text>}
    </View>
    {!!status && <Body muted>{status}</Body>}
    {refund > 0 && <Body>Refunded {savedMoney(refund)}</Body>}
    {rows.map(document => <Button key={document.id} secondary disabled={!!busy}
      title={busy === document.id ? 'Downloading…' : customerDocumentLabel(document, rows)}
      onPress={() => void save(document)}/>)}
    {!!message && <Body>{message}</Body>}
    <ErrorView error={error}/>
  </Card>;
}
