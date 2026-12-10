import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const LOCAL_AVATAR_DIR = path.resolve(__dirname, '../uploads/avatars');

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const MIN_DIMENSION = 32;
const MAX_DIMENSION = 4096;

const ALLOWED_MIME_MAP = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export const isCloudStorageConfigured = () =>
  String(process.env.STORAGE_PROVIDER || '').trim().toLowerCase() === 'cloudinary' &&
  Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
  Boolean(process.env.CLOUDINARY_API_KEY) &&
  Boolean(process.env.CLOUDINARY_API_SECRET);

const detectImageFormatAndDimensions = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 24) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at offsets 16 and 20
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return { mime: 'image/png', ext: 'png', width, height };
  }

  // JPEG: FF D8 FF ... scan for SOF0..SOF3 markers
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0xd9) {
        offset += 2;
        continue;
      }
      const segmentLength = buf.readUInt16BE(offset + 2);
      if (segmentLength < 2) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 9 <= buf.length) {
          const height = buf.readUInt16BE(offset + 5);
          const width = buf.readUInt16BE(offset + 7);
          return { mime: 'image/jpeg', ext: 'jpg', width, height };
        }
      }
      offset += 2 + segmentLength;
    }
    return null;
  }

  // WEBP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP' &&
    buf.length >= 30
  ) {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { mime: 'image/webp', ext: 'webp', width, height };
    }
    if (chunk === 'VP8 ' && buf.toString('ascii', 23, 26) !== '') {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return { mime: 'image/webp', ext: 'webp', width, height };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return { mime: 'image/webp', ext: 'webp', width, height };
    }
  }

  return null;
};

export const validateAndDecodeAvatar = ({ dataUrl, mimeType, imageBase64 }) => {
  let declaredMime = mimeType ? String(mimeType).trim().toLowerCase() : '';
  let rawBase64 = imageBase64 ? String(imageBase64).trim() : '';

  if (dataUrl) {
    const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) {
      throw new Error('Invalid image data URL format');
    }
    declaredMime = match[1].toLowerCase();
    rawBase64 = match[2];
  }

  if (!ALLOWED_MIME_MAP[declaredMime]) {
    throw new Error('Only PNG, JPEG, and WEBP images are allowed');
  }

  if (!rawBase64 || !/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
    throw new Error('Invalid base64 image payload');
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) {
    throw new Error('Image size must be between 1 byte and 2 MB');
  }

  const inspected = detectImageFormatAndDimensions(buffer);
  if (!inspected || inspected.mime !== declaredMime) {
    throw new Error('Uploaded file content does not match a valid PNG, JPEG, or WEBP image');
  }

  if (
    inspected.width < MIN_DIMENSION ||
    inspected.height < MIN_DIMENSION ||
    inspected.width > MAX_DIMENSION ||
    inspected.height > MAX_DIMENSION
  ) {
    throw new Error(
      `Image dimensions must be between ${MIN_DIMENSION}x${MIN_DIMENSION} and ${MAX_DIMENSION}x${MAX_DIMENSION} pixels`
    );
  }

  return { buffer, ...inspected };
};

export const storeAvatarImage = async ({ userId, buffer, ext, mime }) => {
  if (isCloudStorageConfigured()) {
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `qentra/avatars/avatar-${userId}-${crypto.randomUUID()}`;
    const sigBase = `public_id=${publicId}&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash('sha1').update(sigBase).digest('hex');

    const form = new FormData();
    form.append('file', `data:${mime};base64,${buffer.toString('base64')}`);
    form.append('api_key', process.env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('public_id', publicId);
    form.append('signature', signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      { method: 'POST', body: form }
    );
    if (!res.ok) {
      throw new Error('Cloud image upload failed');
    }
    const payload = await res.json();
    return {
      avatarUrl: payload.secure_url,
      storageKey: `cloudinary:${payload.public_id}`,
    };
  }

  await fs.mkdir(LOCAL_AVATAR_DIR, { recursive: true });
  const filename = `avatar-${userId}-${crypto.randomUUID()}.${ext}`;
  const fullPath = path.join(LOCAL_AVATAR_DIR, filename);
  await fs.writeFile(fullPath, buffer);
  return {
    avatarUrl: `/uploads/avatars/${filename}`,
    storageKey: `local:${filename}`,
  };
};

export const deleteStoredAvatar = async (storageKey) => {
  if (!storageKey) return;
  if (storageKey.startsWith('local:')) {
    const filename = path.basename(storageKey.slice('local:'.length));
    const fullPath = path.join(LOCAL_AVATAR_DIR, filename);
    await fs.unlink(fullPath).catch(() => {});
    return;
  }

  if (storageKey.startsWith('cloudinary:') && isCloudStorageConfigured()) {
    const publicId = storageKey.slice('cloudinary:'.length);
    const timestamp = Math.floor(Date.now() / 1000);
    const sigBase = `public_id=${publicId}&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash('sha1').update(sigBase).digest('hex');

    const form = new FormData();
    form.append('public_id', publicId);
    form.append('api_key', process.env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('signature', signature);

    await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/destroy`,
      { method: 'POST', body: form }
    ).catch(() => {});
  }
};
