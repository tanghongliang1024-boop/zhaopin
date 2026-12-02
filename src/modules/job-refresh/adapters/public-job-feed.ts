import type { Catalogue } from '../domain/snapshot-contract';

export async function fingerprint(base: Catalogue, hashing: SubtleCrypto): Promise<string> {
  // Serialize synchronously, before the seed or cached revision can change displayed data.
  const bytes = new TextEncoder().encode(JSON.stringify({roles:base.roles,notices:base.notices}));
  const hash = await hashing.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}

export async function fetchJson(url:string, fetcher:typeof fetch):Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),30000);
  try {
    const response = await fetcher(url,{cache:'no-cache',signal:controller.signal,credentials:'omit'});
    if (!response.ok) throw Error('Job feed unavailable');
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}
