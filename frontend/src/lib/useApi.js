import { useCallback, useEffect, useState } from 'react';
import { request } from '../api';

export default function useApi(path, { fallback = null } = {}) {
  const [state, setState] = useState({ data: fallback, error: '', loading: true });
  const load = useCallback(() => {
    if (!path) return;
    setState((s) => ({ ...s, loading: true }));
    request(path).then((data) => setState({ data, error: '', loading: false }))
      .catch((e) => setState({ data: fallback, error: e.message, loading: false }));
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
