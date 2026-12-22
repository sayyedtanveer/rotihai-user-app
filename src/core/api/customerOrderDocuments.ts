export type CustomerOrderDocument = {
  id: string;
  kind: 'customer' | 'credit' | 'debit';
  issued_at: string;
};

export type CustomerOrderDocuments = {
  rows: CustomerOrderDocument[];
  refunds?: { id: string; amountPaise: number }[];
  refundTotalPaise?: number;
  testMode?: boolean;
};

const documentLabels = {
  customer: 'Download invoice',
  credit: 'Download credit note',
  debit: 'Download debit note',
} as const;

export function customerDocumentLabel(document: CustomerOrderDocument, documents: CustomerOrderDocument[]) {
  const matching = documents.filter(candidate => candidate.kind === document.kind);
  const label = documentLabels[document.kind];
  return matching.length > 1 ? label + ' ' + (matching.indexOf(document) + 1) : label;
}

export function customerRefundTotal(documents?: CustomerOrderDocuments, historicalRefundPaise = 0) {
  if (!documents) return 0;
  const recordedTotal = documents.refundTotalPaise ??
    documents.refunds?.reduce((total, refund) => total + refund.amountPaise, 0) ?? 0;
  return recordedTotal > 0 ? recordedTotal : historicalRefundPaise;
}

export function orderDocumentFilename(disposition: string | null, kind: CustomerOrderDocument['kind']) {
  const filename = disposition?.match(/(?:^|;\s*)filename="?([a-z0-9][a-z0-9._-]{0,120}\.pdf)"?(?=;|$)/i)?.[1];
  const fallback = { customer: 'invoice', credit: 'credit-note', debit: 'debit-note' }[kind];
  return filename ?? 'RotiHai-' + fallback + '.pdf';
}
