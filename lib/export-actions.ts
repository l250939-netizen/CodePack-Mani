/** Keep the object URL alive long enough for the browser to start reading large exports. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function copyText(blob: Blob): Promise<boolean> {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ "text/plain": blob.slice(0, blob.size, "text/plain") }),
    ]);
    return true;
  } catch {
    return false;
  }
}
