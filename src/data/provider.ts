/** The timeframe of a provider string (after its last `@`), or undefined. */
export function providerTimeframe(provider: string): string | undefined {
  const at = provider.lastIndexOf('@');
  return at >= 0 && at < provider.length - 1 ? provider.slice(at + 1) : undefined;
}
