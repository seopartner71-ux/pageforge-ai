import { isSerperBalanceError } from '../_shared/serperBalance.ts';

/** Provider balance exhaustion is an unavailable search, not an empty SERP. */
export function classifySerperError(status: number, body: string) {
  const insufficientCredits = isSerperBalanceError(body);
  return {
    status: insufficientCredits ? 200 : 502,
    payload: {
      code: insufficientCredits ? 'SERPER_INSUFFICIENT_CREDITS' : 'SERPER_ERROR',
      error: insufficientCredits ? 'Serper search balance is empty.' : `Serper error: ${body}`,
      provider: 'serper',
      provider_status: status,
      details: body,
    },
  };
}