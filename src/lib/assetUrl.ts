export function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  const baseUrl = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return `${baseUrl}${clean}`;
}
