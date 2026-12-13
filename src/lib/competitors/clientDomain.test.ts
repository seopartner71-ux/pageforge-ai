import { describe, expect, it } from 'vitest';
import { findClientRow, normalizeClientDomain } from '../../../supabase/functions/_shared/competitor-client';

describe('client domain comparison', () => {
  it('matches a client URL against the exported domain', () => {
    const row = { domain: 'epack.ru', traffic: 42 };
    expect(findClientRow([row], 'https://www.epack.ru/catalog/')).toEqual(row);
  });
  it('does not invent a missing client or match another domain', () => {
    expect(findClientRow([{ domain: 'other-epack.ru' }], 'epack.ru')).toBeUndefined();
  });
  it('rejects an invalid client domain', () => {
    expect(normalizeClientDomain('это не домен')).toBe('');
  });
});