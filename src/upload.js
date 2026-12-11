const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const { AppError } = require('./errors');

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_MAX_BYTES = 3 * 1024 * 1024;
const UPLOADS_ROOT = path.join(__dirname, '..', 'uploads');

function magicType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function multerError(err) {
  if (!err) return null;
  if (err.code === 'LIMIT_FILE_SIZE') return new AppError(413, 'upload.size');
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return new AppError(400, 'upload.count');
  return new AppError(400, 'upload.type');
}

function makeUpload({ maxBytes, maxFiles }) {
  const instance = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: maxFiles }
  });
  return {
    single: (field) => (req, res, next) => {
      instance.single(field)(req, res, (err) => next(multerError(err) || undefined));
    },
    array: (field, count) => (req, res, next) => {
      instance.array(field, count)(req, res, (err) => next(multerError(err) || undefined));
    }
  };
}

const avatarUpload = makeUpload({ maxBytes: AVATAR_MAX_BYTES, maxFiles: 1 });
const productUpload = makeUpload({ maxBytes: IMAGE_MAX_BYTES, maxFiles: 5 });
const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
const documentUpload = makeUpload({ maxBytes: DOCUMENT_MAX_BYTES, maxFiles: 1 });
const PRIVATE_ROOT = path.join(__dirname, '..', 'private');

async function saveProcessed(buffer, subdir) {
  const dir = path.join(UPLOADS_ROOT, subdir);
  await fs.mkdir(dir, { recursive: true });
  const filename = crypto.randomBytes(16).toString('hex') + '.webp';
  await fs.writeFile(path.join(dir, filename), buffer);
  return '/uploads/' + subdir + '/' + filename;
}

// Перекодирует загруженное изображение в webp; тип проверяем по магическим байтам, а не по MIME из запроса
async function processImage(buffer, options) {
  if (!magicType(buffer)) throw new AppError(400, 'upload.type');
  try {
    let job = sharp(buffer).rotate();
    if (options.width && options.height) {
      job = job.resize(options.width, options.height, { fit: 'cover' });
    } else if (options.maxSide) {
      job = job.resize({ width: options.maxSide, height: options.maxSide, fit: 'inside', withoutEnlargement: true });
    }
    return await job.webp({ quality: 80 }).toBuffer();
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(400, 'upload.type');
  }
}

async function saveAvatar(file) {
  if (!file) throw new AppError(400, 'upload.type');
  const processed = await processImage(file.buffer, { width: 256, height: 256 });
  return saveProcessed(processed, 'avatars');
}

async function saveProductImages(files) {
  const urls = [];
  for (const file of files || []) {
    const processed = await processImage(file.buffer, { maxSide: 1200 });
    urls.push(await saveProcessed(processed, 'products'));
  }
  return urls;
}

// Удаляет только файлы внутри uploads/<subdir>, путь из базы не используется как есть
async function deleteUpload(url, subdir) {
  if (!url || typeof url !== 'string') return;
  const prefix = '/uploads/' + subdir + '/';
  if (!url.startsWith(prefix)) return;
  const name = path.basename(url);
  await fs.unlink(path.join(UPLOADS_ROOT, subdir, name)).catch(() => {});
}

// Документы верификации: PDF или изображение по магическим байтам, хранятся вне публичной папки uploads
function documentMagic(buffer) {
  if (!buffer || buffer.length < 5) return null;
  if (buffer.toString('ascii', 0, 5) === '%PDF-') return { ext: '.pdf', type: 'application/pdf' };
  const image = magicType(buffer);
  if (image) return { ext: '.' + image, type: 'image/' + (image === 'jpeg' ? 'jpeg' : image) };
  return null;
}

async function saveVerificationDocument(file) {
  if (!file) throw new AppError(400, 'verification.document');
  const kind = documentMagic(file.buffer);
  if (!kind) throw new AppError(400, 'verification.document');
  const dir = path.join(PRIVATE_ROOT, 'verifications');
  await fs.mkdir(dir, { recursive: true });
  const filename = crypto.randomBytes(16).toString('hex') + kind.ext;
  await fs.writeFile(path.join(dir, filename), file.buffer);
  return { filename, contentType: kind.type };
}

function verificationFilePath(filename) {
  if (!filename || typeof filename !== 'string') return null;
  return path.join(PRIVATE_ROOT, 'verifications', path.basename(filename));
}

module.exports = {
  avatarUpload, productUpload, processImage, saveAvatar, saveProductImages, deleteUpload, magicType, saveProcessed,
  documentUpload, saveVerificationDocument, verificationFilePath, documentMagic,
  AVATAR_MAX_BYTES, IMAGE_MAX_BYTES, DOCUMENT_MAX_BYTES, UPLOADS_ROOT, PRIVATE_ROOT
};
