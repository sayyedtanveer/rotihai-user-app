import type {QueryClient} from '@tanstack/react-query';

export async function refreshCustomerOrder(client: Pick<QueryClient,'cancelQueries'|'invalidateQueries'>,
  owner: string, data: Record<string,unknown>) {
  if (data.userId !== owner || typeof data.orderId !== 'string' || !data.orderId) return;
  const id = encodeURIComponent(data.orderId);
  const paths = ['/api/orders/'+id, '/api/payments/verification-status/'+id,
    '/api/orders','/api/user/orders','/api/orders/active'];
  await Promise.all(paths.map(async path => {
    const filter={queryKey:['customer',owner,path],exact:true};
    await client.cancelQueries(filter);
    await client.invalidateQueries(filter);
  }));
}
