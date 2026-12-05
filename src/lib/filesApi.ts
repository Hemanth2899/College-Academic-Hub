import { MAX_FILE_SIZE_BYTES } from './constants';
import { auth } from './firebase';

export interface UploadedFileResponse {
  fileId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  viewUrl: string;
  downloadUrl: string;
}

export async function fetchFileDownloadStats(): Promise<Record<string, number>> {
  try {
    const res = await fetch('/api/files/stats');
    if (!res.ok) return {};
    const data = (await res.json()) as { stats?: Record<string, number> };
    return data.stats || {};
  } catch {
    return {};
  }
}

export async function uploadFileToVault(
  file: File,
  onProgress?: (percent: number, loadedBytes: number) => void,
): Promise<UploadedFileResponse> {
  if (file.size <= 0) {
    throw new Error('The selected file is empty.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 99 MB maximum upload size.');
  }

  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in before uploading a file.');
  }

  const idToken = await user.getIdToken();

  return new Promise<UploadedFileResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/files/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct, event.loaded);
      }
    };

    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText || '{}') as UploadedFileResponse & {
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.fileId) {
          resolve(payload);
        } else {
          reject(new Error(payload.error || 'File upload failed. Please try again.'));
        }
      } catch {
        reject(new Error('Unexpected server response during file upload.'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error during file upload. Check your connection and try again.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload cancelled.'));
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

export async function deleteFileFromVault(fileId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to delete files.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch(`/api/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!res.ok && res.status !== 404) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Could not remove file from storage.');
  }
}

export function getFileViewUrl(fileId: string): string {
  return `/api/files/${encodeURIComponent(fileId)}`;
}

export function getFileDownloadUrl(fileId: string): string {
  return `/api/files/${encodeURIComponent(fileId)}/download`;
}
