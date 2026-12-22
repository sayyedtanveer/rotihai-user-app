let activeCleanup: (() => void) | undefined;

export async function openCashfreeSandbox(
  merchantOrderId: string, sessionId: string, isCurrent: () => boolean, onReturn: () => void,
): Promise<() => void> {
  const [{ CFPaymentGatewayService }, { CFSession, CFEnvironment }] = await Promise.all([
    import("react-native-cashfree-pg-sdk"),
    import("cashfree-pg-api-contract"),
  ]).catch(() => { throw new Error("Cashfree requires a native RotiHai development build."); });
  if (!isCurrent()) return () => {};
  activeCleanup?.();
  const cleanup = () => {
    if (activeCleanup !== cleanup) return;
    activeCleanup = undefined;
    CFPaymentGatewayService.removeCallback();
  };
  activeCleanup = cleanup;
  const returned = (orderId: string) => {
    if (orderId !== merchantOrderId || !isCurrent()) return;
    cleanup();
    onReturn();
  };
  try {
    CFPaymentGatewayService.setCallback({ onVerify: returned, onError: (_error, orderId) => returned(orderId) });
    CFPaymentGatewayService.doWebPayment(new CFSession(sessionId, merchantOrderId, CFEnvironment.SANDBOX));
  } catch {
    cleanup();
    throw new Error("Cashfree could not open. Check the saved payment status before trying again.");
  }
  return cleanup;
}
