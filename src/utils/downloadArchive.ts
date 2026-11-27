export async function triggerArchiveDownload(
  url: string,
  filename: string,
  onStatus?: (loading: boolean, error?: string) => void,
): Promise<void> {
  onStatus?.(true);
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);
    onStatus?.(false);
  } catch {
    // Direct fallback anchor if fetch fails
    const fallback = document.createElement('a');
    fallback.href = url;
    fallback.download = filename;
    document.body.appendChild(fallback);
    fallback.click();
    fallback.remove();
    onStatus?.(false);
  }
}
