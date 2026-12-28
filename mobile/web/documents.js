const types = new Map([
  ['csv', 'text/csv'], ['ics', 'text/calendar'], ['json', 'application/json'],
]);

export function exportRequest(href, filename, origin) {
  const url = new URL(href);
  const mime = types.get(filename.split('.').pop()?.toLowerCase());
  return url.protocol === 'blob:' && url.origin === origin && mime ? { filename, mime } : null;
}

async function save(link, request, documents) {
  // Acquire the blob before V4 releases its temporary URL.
  const response = await fetch(link.href);
  if (!response.ok) throw new Error('读取导出文件失败。');
  const blob = await response.blob();
  if (blob.size > 4 * 1024 * 1024) throw new Error('文件超过 4 MiB，请缩小导出范围。');
  const reader = new FileReader();
  const data = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return documents.save({ ...request, data });
}

export function mountDownloads(doc, documents) {
  const download = event => {
    const link = event.target.closest?.('a[download]');
    if (!link || !link.href) return;
    const request = exportRequest(link.href, link.download, doc.location.origin);
    if (!request) return;
    event.preventDefault();
    const complete = status => link.dispatchEvent(new doc.defaultView.CustomEvent('gaojiu:download-result', { detail: status }));
    void save(link, request, documents).then(result => {
      if (typeof result?.saved === 'boolean') complete(result.saved ? 'saved' : 'cancelled');
    }, error => {
      complete('error');
      doc.defaultView.alert(error?.message || '保存失败，请重试。');
    });
  };
  doc.addEventListener('click', download, true);
  return () => doc.removeEventListener('click', download, true);
}
