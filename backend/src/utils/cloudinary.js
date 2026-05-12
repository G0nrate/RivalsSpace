/**
 * Конфигурация и утилиты для работы с Cloudinary.
 */
const cloudinary = require('cloudinary').v2;
const { AppError } = require('../middleware/error.middleware');

function trimEnv(key) {
  const v = process.env[key];
  if (typeof v !== 'string') return '';
  return v.trim();
}

// Сначала подхват env (CLOUDINARY_URL и др.), затем переопределение только если заданы все три переменные.
cloudinary.config(true);

const discreteCloudName = trimEnv('CLOUDINARY_CLOUD_NAME');
const discreteApiKey = trimEnv('CLOUDINARY_API_KEY');
const discreteApiSecret = trimEnv('CLOUDINARY_API_SECRET');

if (discreteCloudName && discreteApiKey && discreteApiSecret) {
  cloudinary.config({
    cloud_name: discreteCloudName,
    api_key: discreteApiKey,
    api_secret: discreteApiSecret,
  });
}

function assertCloudinaryConfigured() {
  const c = cloudinary.config();
  if (c.cloud_name && c.api_key && c.api_secret) return;
  throw new AppError(
    'Не настроен Cloudinary: задайте CLOUDINARY_URL или все три переменные CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.',
    'CONFIG_ERROR',
    503
  );
}

/**
 * Загружает изображение в Cloudinary из base64 строки или URL.
 * @param {string} fileData - base64 строка или URL изображения
 * @param {string} folder - папка в Cloudinary (например, 'avatars')
 * @returns {Promise<string>} URL загруженного изображения
 */
async function uploadImage(fileData, folder = 'avatars') {
  assertCloudinaryConfigured();
  try {
    const result = await cloudinary.uploader.upload(fileData, {
      folder,
      transformation: [{ width: 400, height: 400, crop: 'fill' }],
    });
    return result.secure_url;
  } catch (err) {
    const code = Number(err?.http_code ?? err?.error?.http_code);
    if (code === 403) {
      throw new AppError(
        'Cloudinary отклонил загрузку (403). Проверьте API secret, права ключей и настройки папки в консоли Cloudinary.',
        'CLOUDINARY_FORBIDDEN',
        503
      );
    }
    throw err;
  }
}

module.exports = { uploadImage };
