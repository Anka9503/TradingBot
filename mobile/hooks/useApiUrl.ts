import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { getApiUrl, setApiUrl as saveApiUrl } from '../services/storage';

export function useApiUrl() {
  const [apiUrl, setApiUrlState] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    getApiUrl().then((url) => {
      setApiUrlState(url);
      api.setBaseUrl(url);
      setLoaded(true);
    });
  }, []);

  const updateApiUrl = useCallback(async (url: string) => {
    const trimmed = url.replace(/\/+$/, '');
    setApiUrlState(trimmed);
    api.setBaseUrl(trimmed);
    await saveApiUrl(trimmed);
  }, []);

  return { apiUrl, setApiUrl: updateApiUrl, loaded };
}
