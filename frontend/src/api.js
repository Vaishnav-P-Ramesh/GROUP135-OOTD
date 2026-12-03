const apiOrigin = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export async function apiFetch(path, options) {
  if (['/api/stylist/chat', '/api/tryon', '/api/fetch-garment'].includes(path)) {
    const token = localStorage.getItem('ootd_auth_token');
    if (token) options = { ...options, headers: { ...options?.headers, Authorization: `Bearer ${token}` } };
  }
  const useLocalGpu = !apiOrigin &&
    ['ootd-tryon.vercel.app', 'frontend-murex-three-37.vercel.app'].includes(location.hostname) &&
    ['/api/tryon', '/api/fetch-garment'].includes(path);
  const origin = useLocalGpu ? 'http://127.0.0.1:7860' : apiOrigin;
  try {
    return await fetch(`${origin}${path}`, options);
  } catch (error) {
    if (useLocalGpu) throw new Error('Could not reach the GPU on this computer. Allow local network access for this site and check that OOTD is running on port 7860.');
    throw error;
  }
}
