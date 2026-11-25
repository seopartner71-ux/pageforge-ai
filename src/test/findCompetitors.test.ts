import { describe, expect, it } from 'vitest';
import { classifySerperError } from '../../supabase/functions/find-competitors/providerError';
import { checkSerperBalance, SerperBalanceError } from '../../supabase/functions/_shared/serperBalance';

describe('competitor search provider failures', () => {
  it('handles the reported Serper balance error without a 502 or fabricated competitors', () => {
    const result = classifySerperError(400, '{"message":"Not enough credits","statusCode":400}');
    expect(result.status).toBe(200);
    expect(result.payload.code).toBe('SERPER_INSUFFICIENT_CREDITS');
    expect(result.payload.provider_status).toBe(400);
    expect(result.payload).not.toHaveProperty('competitors');
  });

  it('does not disguise other provider failures as balance exhaustion', () => {
    const result = classifySerperError(401, '{"message":"Invalid API key"}');
    expect(result.status).toBe(502);
    expect(result.payload.code).toBe('SERPER_ERROR');
    expect(result.payload.provider_status).toBe(401);
  });

  it('stops required search flows on the same provider balance error', async () => {
    const response = new Response('{"message":"Not enough credits","statusCode":400}', { status: 400 });
    await expect(checkSerperBalance(response)).rejects.toBeInstanceOf(SerperBalanceError);
    expect(await response.text()).toContain('Not enough credits');
  });

  it('allows real successful search responses and does not misclassify unrelated failures', async () => {
    await expect(checkSerperBalance(new Response('{"organic":[]}', { status: 200 }))).resolves.toBeUndefined();
    await expect(checkSerperBalance(new Response('{"message":"Invalid API key"}', { status: 401 }))).resolves.toBeUndefined();
  });
});