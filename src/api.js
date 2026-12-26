import { useCallback, useEffect, useRef, useState } from 'react';

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Could not reach the shop. Check the internet connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && data?.locked) window.dispatchEvent(new Event('shop-locked'));
  if (!res.ok) throw new Error(data?.error ?? 'The server is not answering properly. Try again in a moment.');
  return data;
}

/** Loads a path, keeps the last result on screen while a new one loads, and can be refreshed. */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const turn = (latest.current += 1);
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await api(path);
      if (turn === latest.current) setState({ data, error: '', loading: false });
    } catch (e) {
      if (turn === latest.current) setState((s) => ({ ...s, error: e.message, loading: false }));
    }
  }, [path]);
  useEffect(() => {
    reload();
    return () => { latest.current += 1; };
  }, [reload]);
  return { ...state, reload };
}
