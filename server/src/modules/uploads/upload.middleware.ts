import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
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
