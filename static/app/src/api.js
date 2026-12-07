import { invoke, router } from '@forge/bridge';

export async function call(name, payload) {
  try {
    return await invoke(name, payload);
  } catch (e) {
    const msg = String(e?.message || e).replace(/^Error:\s*/, '');
    throw new Error(msg || 'Something went wrong.');
  }
}

export function openUrl(url) {
  if (!url) return;
  router.open(url).catch(() => window.open(url, '_blank', 'noopener'));
}
