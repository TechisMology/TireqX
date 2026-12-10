/**
 * Reads a browser File object into a Base64-encoded string.
 * @param {File} file - Selected file from an `<input type="file">` element.
 * @returns {Promise<string>} Base64 representation of the file bytes.
 */
export async function readFileAsBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Formats a byte count into a human-readable file size string.
 * @param {number} bytes - Raw file size in bytes.
 * @returns {string} Formatted string in `B`, `KB`, or `MB`.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
