function normalizeUrl(value: string) {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) return undefined;

  const url = new URL(trimmed);
  return url.origin;
}

export function getPublicBaseUrl() {
  if (process.env.BETTER_AUTH_URL) {
    return normalizeUrl(process.env.BETTER_AUTH_URL);
  }

  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    const domain = process.env.RAILWAY_PUBLIC_DOMAIN.trim();
    return normalizeUrl(domain.startsWith('http') ? domain : `https://${domain}`);
  }

  return undefined;
}

export function getTrustedOrigins() {
  const origins = new Set<string>();
  const publicBaseUrl = getPublicBaseUrl();

  if (publicBaseUrl) origins.add(publicBaseUrl);

  for (const origin of (process.env.TRUSTED_ORIGINS ?? '').split(',')) {
    const normalized = normalizeUrl(origin);
    if (normalized) origins.add(normalized);
  }

  return [...origins];
}
