import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env } from '../../config/env';
import { Errors } from '../../lib/errors';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext =
      file.mimetype === 'image/png'
        ? '.png'
        : file.mimetype === 'image/webp'
        ? '.webp'
        : file.mimetype === 'image/gif'
        ? '.gif'
        : '.jpg';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

export const imageUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(Errors.validation('Unsupported image type.', { file: 'Use JPEG, PNG, WebP, or GIF.' }));
      return;
    }
    cb(null, true);
  },
});

/**
 * Persists a Multer-uploaded image to Supabase Storage when configured,
 * falling back to the local `/uploads/<filename>` path otherwise.
 */
export async function persistUploadedImage(
  file: Express.Multer.File,
  folder: string
): Promise<string> {
  if (!env.supabase.url || !env.supabase.serviceRoleKey) {
    return `/uploads/${file.filename}`;
  }

  const bucket = env.supabase.storageBucket || 'questboard-uploads';
  const objectPath = `${folder.replace(/^\/+|\/+$/g, '')}/${file.filename}`;
  const endpoint = `${env.supabase.url}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`;

  try {
    const buffer = await fs.promises.readFile(file.path);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.supabase.serviceRoleKey}`,
        apikey: env.supabase.serviceRoleKey,
        'Content-Type': file.mimetype,
        'x-upsert': 'true',
      },
      body: buffer,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.warn(`[upload] Supabase Storage failed (${response.status}): ${errText}`);
      return `/uploads/${file.filename}`;
    }

    await fs.promises.unlink(file.path).catch(() => undefined);
    return `${env.supabase.url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectPath}`;
  } catch (err) {
    console.warn('[upload] Supabase Storage error, falling back to local disk:', err);
    return `/uploads/${file.filename}`;
  }
}
