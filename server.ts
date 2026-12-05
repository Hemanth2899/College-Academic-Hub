import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE_SIZE_BYTES = 99 * 1024 * 1024; // 99 MB exact limit (103,809,024 bytes)

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const INDEX_FILE = path.resolve(UPLOADS_DIR, 'file-index.json');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

interface StoredFileRecord {
  fileId: string;
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByUid: string;
  uploadedAt: string;
  downloads: number;
}

type FileIndex = Record<string, StoredFileRecord>;

function loadFileIndex(): FileIndex {
  try {
    if (!fs.existsSync(INDEX_FILE)) {
      return {};
    }
    const raw = fs.readFileSync(INDEX_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as FileIndex) : {};
  } catch {
    return {};
  }
}

function saveFileIndex(index: FileIndex): void {
  const tmpPath = path.resolve(UPLOADS_DIR, `file-index.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(index, null, 2), 'utf-8');
  fs.renameSync(tmpPath, INDEX_FILE);
}

let fileIndex: FileIndex = loadFileIndex();

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const config = JSON.parse(raw) as { projectId?: string };
  if (!config.projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  return config.projectId;
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email?: string;
  };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
    });

    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const emailVerified = payload.email_verified === true;
    const hasPhone = typeof payload.phone_number === 'string' && payload.phone_number.length >= 7;

    if (!uid || (!emailVerified && !hasPhone)) {
      res.status(403).json({ error: 'A verified student account is required.' });
      return;
    }

    req.authUser = {
      uid,
      email: typeof payload.email === 'string' ? payload.email : undefined,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
  }
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.csv',
  '.md',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.zip',
  '.rar',
  '.7z',
  '.c',
  '.cpp',
  '.java',
  '.py',
]);

const INLINE_PREVIEW_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
]);

function sanitizeOriginalFilename(rawName: string): string {
  const base = path.basename(rawName || 'document');
  const cleaned = base.replace(/[^\w.\-\s()]/g, '_').replace(/\s+/g, ' ').trim();
  return (cleaned || 'document').slice(0, 180);
}

function resolveConfinedFilePath(storedName: string): string | null {
  if (!/^[a-f0-9\-]{36}(\.[a-z0-9]{1,8})?$/i.test(storedName)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, storedName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    const uniqueName = `${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(
        new Error(
          'Unsupported file type. Upload PDF, Word, PowerPoint, Excel, images, text, code, or ZIP archives.',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', maxFileSizeBytes: MAX_FILE_SIZE_BYTES });
  });

  // Public download counters for display in the repository UI
  app.get('/api/files/stats', (_req, res) => {
    const stats: Record<string, number> = {};
    for (const [id, rec] of Object.entries(fileIndex)) {
      stats[id] = rec.downloads || 0;
    }
    res.json({ stats });
  });

  // Authenticated 99 MB streaming upload
  app.post(
    '/api/files/upload',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      upload.single('file')(req, res, (err: unknown) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({ error: 'File exceeds the 99 MB maximum upload limit.' });
            return;
          }
          const message = err instanceof Error ? err.message : 'File upload failed.';
          res.status(400).json({ error: message });
          return;
        }

        const file = req.file;
        const uid = req.authUser?.uid;
        if (!file || !uid) {
          res.status(400).json({ error: 'No file attached.' });
          return;
        }

        const safeOriginalName = sanitizeOriginalFilename(file.originalname);
        const fileId = file.filename;
        const ext = path.extname(safeOriginalName).toLowerCase();
        const inferredMime =
          ext === '.pdf'
            ? 'application/pdf'
            : ext === '.png'
              ? 'image/png'
              : ext === '.jpg' || ext === '.jpeg'
                ? 'image/jpeg'
                : ext === '.webp'
                  ? 'image/webp'
                  : ext === '.gif'
                    ? 'image/gif'
                    : ext === '.txt' || ext === '.c' || ext === '.cpp' || ext === '.java' || ext === '.py'
                      ? 'text/plain'
                      : ext === '.csv'
                        ? 'text/csv'
                        : ext === '.md'
                          ? 'text/markdown'
                          : file.mimetype || 'application/octet-stream';

        const record: StoredFileRecord = {
          fileId,
          storedName: file.filename,
          originalName: safeOriginalName,
          mimeType: inferredMime.slice(0, 120),
          sizeBytes: file.size,
          uploadedByUid: uid,
          uploadedAt: new Date().toISOString(),
          downloads: 0,
        };

        fileIndex[fileId] = record;
        saveFileIndex(fileIndex);

        res.status(201).json({
          fileId: record.fileId,
          fileName: record.originalName,
          mimeType: record.mimeType,
          fileSizeBytes: record.sizeBytes,
          viewUrl: `/api/files/${encodeURIComponent(record.fileId)}`,
          downloadUrl: `/api/files/${encodeURIComponent(record.fileId)}/download`,
        });
      });
    },
  );

  // Public inline preview for visiting students
  app.get('/api/files/:fileId', (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '');
    const record = fileIndex[fileId];
    if (!record) {
      res.status(404).json({ error: 'File not found in CampusVault storage.' });
      return;
    }

    const confinedPath = resolveConfinedFilePath(record.storedName);
    if (!confinedPath || !fs.existsSync(confinedPath)) {
      res.status(404).json({ error: 'File is no longer available on disk.' });
      return;
    }

    const canInline = INLINE_PREVIEW_MIMES.has(record.mimeType);
    const safeDispositionName = record.originalName.replace(/"/g, '');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${canInline ? 'inline' : 'attachment'}; filename="${safeDispositionName}"`,
    );
    if (!canInline) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    }
    res.sendFile(confinedPath);
  });

  // Public download endpoint (increments download counter)
  app.get('/api/files/:fileId/download', (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '');
    const record = fileIndex[fileId];
    if (!record) {
      res.status(404).json({ error: 'File not found in CampusVault storage.' });
      return;
    }

    const confinedPath = resolveConfinedFilePath(record.storedName);
    if (!confinedPath || !fs.existsSync(confinedPath)) {
      res.status(404).json({ error: 'File is no longer available on disk.' });
      return;
    }

    record.downloads = (record.downloads || 0) + 1;
    saveFileIndex(fileIndex);

    const safeDispositionName = record.originalName.replace(/"/g, '');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeDispositionName}"`);
    res.sendFile(confinedPath);
  });

  // Authenticated owner-only deletion
  app.delete(
    '/api/files/:fileId',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const fileId = String(req.params.fileId || '');
      const record = fileIndex[fileId];
      if (!record) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      if (record.uploadedByUid !== req.authUser?.uid) {
        res.status(403).json({ error: 'Only the student who uploaded this file can delete it.' });
        return;
      }

      const confinedPath = resolveConfinedFilePath(record.storedName);
      if (confinedPath && fs.existsSync(confinedPath)) {
        fs.unlinkSync(confinedPath);
      }
      delete fileIndex[fileId];
      saveFileIndex(fileIndex);

      res.json({ deleted: true, fileId });
    },
  );

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusVault server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CampusVault server:', err);
  process.exit(1);
});
