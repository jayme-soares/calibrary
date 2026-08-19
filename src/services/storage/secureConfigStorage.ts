/**
 * Reversible obfuscation for the connection password before it's persisted
 * to localStorage via Zustand's `persist` middleware.
 *
 * This is NOT encryption and provides no real security against anyone with
 * access to the browser's storage — it only avoids storing the password as
 * plain readable text at rest. The Setup screen must tell the user this
 * explicitly ("don't reuse a password you use elsewhere"). Real hardening
 * (browser credential storage, or a backend proxy that never exposes creds
 * to the client) is out of scope for this phase — see plan's risk notes.
 */

const XOR_KEY = 'calibre-reader-local-obfuscation';

function xor(input: string, key: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    out += String.fromCharCode(input.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

export function obfuscate(plain: string): string {
  if (!plain) return '';
  try {
    return btoa(xor(plain, XOR_KEY));
  } catch {
    return '';
  }
}

export function deobfuscate(stored: string): string {
  if (!stored) return '';
  try {
    return xor(atob(stored), XOR_KEY);
  } catch {
    return '';
  }
}
