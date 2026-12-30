export function csrfToken(cookie: string[] | string | undefined) {
  const parts = Array.isArray(cookie) ? cookie : cookie ? [cookie] : [];
  for (const part of parts) {
    const pair = part.split(';')[0] ?? '';
    if (pair.startsWith('noh_csrf=')) return pair.slice('noh_csrf='.length);
  }
  return '';
}
