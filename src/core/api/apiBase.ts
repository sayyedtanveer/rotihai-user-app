export function apiOrigin(configured: string | undefined): string {
 return (configured || '').replace(/\/+$/, '').replace(/\/api$/, '');
}
export const sharedUsbTestMode = typeof __DEV__ !== 'undefined' && __DEV__ &&
  /^http:\/\/(?:127\.0\.0\.1|localhost):5173$/.test(apiOrigin(process.env.EXPO_PUBLIC_API_BASE_URL));

export function validatedApiOrigin(configured: string | undefined, development: boolean, internalLanTest = process.env.EXPO_PUBLIC_INTERNAL_LAN_TEST === '1'): string {
 const origin = apiOrigin(configured);
 if (!origin || origin.includes('example.com')) throw new Error('The service is not connected yet. Please try again later.');
 const host = /^http:\/\/([^/:]+|\[::1\])(?::\d+)?$/.exec(origin)?.[1];
 const octets = host?.split('.').map(Number);
 const privateAddress = octets?.length === 4 && octets.every(value => Number.isInteger(value) && value >= 0 && value <= 255)
  && (octets[0] === 10 || (octets[0] === 192 && octets[1] === 168)
   || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31));
 const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || privateAddress;
 if (!origin.startsWith('https://') && !(development && local) && !(internalLanTest && privateAddress)) throw new Error('A secure HTTPS connection is required.');
 return origin;
}
