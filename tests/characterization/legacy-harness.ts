import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/** Runs the shipped legacy source unchanged; only browser/network boundaries are replaced. */
export function loadLegacy(name: string, overrides: Record<string, unknown> = {}) {
  const document = Object.assign(new EventTarget(), {
    getElementById: () => null,
    baseURI: 'https://fixture.invalid/',
    hidden: false,
  });
  const window = new EventTarget() as EventTarget & Record<string, any>;
  const globals = {
    window, document, URL, URLSearchParams, TextEncoder, Blob, Event, CustomEvent,
    setTimeout, clearTimeout, console, ...overrides,
  };
  vm.runInNewContext(readFileSync(new URL(`../../dist/${name}`, import.meta.url), 'utf8'), globals, {filename: name});
  return globals.window;
}

export class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
}
