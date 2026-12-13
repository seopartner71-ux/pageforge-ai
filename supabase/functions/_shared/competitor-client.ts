export function normalizeClientDomain(value: string): string {
  const input = value.trim();
  if (!input) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) return '';
    return url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  } catch { return ''; }
}

export function findClientRow<T extends { domain: string }>(rows: T[], domain: string): T | undefined {
  const normalized = normalizeClientDomain(domain);
  return normalized ? rows.find(row => normalizeClientDomain(row.domain) === normalized) : undefined;
}