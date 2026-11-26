const {
  S3Client,
  DeleteObjectCommand,
  GetObjectCommand,
} = require('@aws-sdk/client-s3');
const { Upload } = require('@aws-sdk/lib-storage');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { Readable } = require('stream');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const R2_BUCKET = process.env.R2_BUCKET_NAME || 'lms-media';
const DEFAULT_PRESIGN_EXPIRY_SECONDS = 300; // 5 minutes per project brief

let r2ClientInstance = null;

/**
 * Lazy-initialized S3-compatible R2 client (keeps credentials encapsulated).
 */
const getR2Client = () => {
  if (!r2ClientInstance) {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error('R2 storage configuration is incomplete.');
    }

    r2ClientInstance = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return r2ClientInstance;
};

/**
 * Structured logger that never outputs secret credentials.
 */
const logStructured = (level, event, meta = {}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    service: 'R2StorageService',
    level,
    event,
    ...meta,
  };
  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
};

/**
 * Sanitize error messages so no credentials or internal endpoints leak to callers.
 */
const sanitizeStorageError = (operation, error, meta = {}) => {
  const safeMessage = error?.message || 'Unknown storage error';
  logStructured('error', `${operation}_FAILED`, {
    ...meta,
    code: error?.name || error?.Code || 'STORAGE_ERROR',
    message: safeMessage,
  });

  const wrapped = new Error(`R2 storage operation failed (${operation}).`);
  wrapped.statusCode = error?.$metadata?.httpStatusCode || 502;
  return wrapped;
};

/**
 * Generate a collision-safe structured object key for R2.
 */
const buildObjectKey = ({ folder = 'documents', originalName = 'file.pdf', customKey } = {}) => {
  if (customKey) return customKey;

  const ext = path.extname(originalName) || '.pdf';
  const baseName = path
    .basename(originalName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60);

  const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
  return `${cleanFolder}/${Date.now()}-${uuidv4()}-${baseName}${ext.toLowerCase()}`;
};

/**
 * Upload a Buffer or Readable Stream to Cloudflare R2 using multipart/streaming upload.
 * @param {object} params
 * @param {Buffer|Readable} params.body - File Buffer or Readable Stream
 * @param {string} [params.key] - Explicit R2 object key
 * @param {string} [params.folder] - Folder prefix if key is not provided
 * @param {string} [params.originalName] - Original file name
 * @param {string} [params.contentType] - MIME type (e.g., 'application/pdf')
 * @param {number} [params.size] - Optional byte size
 * @returns {Promise<{provider: 'r2', bucket: string, key: string, contentType: string, size?: number}>}
 */
const uploadFile = async ({
  body,
  key,
  folder = 'documents',
  originalName = 'document.pdf',
  contentType = 'application/pdf',
  size,
}) => {
  if (!body || (!Buffer.isBuffer(body) && !(body instanceof Readable))) {
    throw Object.assign(new Error('Invalid file payload: expected Buffer or Readable stream.'), {
      statusCode: 400,
    });
  }

  const objectKey = buildObjectKey({ folder, originalName, customKey: key });

  try {
    const client = getR2Client();

    // @aws-sdk/lib-storage Upload handles both Buffers and Streams with automatic multipart support
    const parallelUpload = new Upload({
      client,
      params: {
        Bucket: R2_BUCKET,
        Key: objectKey,
        Body: body,
        ContentType: contentType,
      },
      queueSize: 4,
      partSize: 5 * 1024 * 1024, // 5MB chunks for multipart streaming
    });

    await parallelUpload.done();

    const finalSize = Buffer.isBuffer(body) ? body.length : size;

    logStructured('info', 'UPLOAD_SUCCESS', {
      bucket: R2_BUCKET,
      key: objectKey,
      contentType,
      size: finalSize || null,
    });

    return {
      provider: 'r2',
      bucket: R2_BUCKET,
      key: objectKey,
      contentType,
      ...(finalSize !== undefined ? { size: finalSize } : {}),
    };
  } catch (error) {
    throw sanitizeStorageError('UPLOAD', error, { bucket: R2_BUCKET, key: objectKey });
  }
};

/**
 * Generate a temporary presigned GET URL for private R2 object access.
 * @param {object} params
 * @param {string} params.key - R2 object key
 * @param {number} [params.expiresIn=300] - Expiry in seconds (default 5 minutes)
 * @param {string} [params.fileName] - Optional download filename hint
 * @returns {Promise<{url: string, expiresIn: number}>}
 */
const getDownloadUrl = async ({ key, expiresIn = DEFAULT_PRESIGN_EXPIRY_SECONDS, fileName }) => {
  if (!key) {
    throw Object.assign(new Error('Object key is required to generate download URL.'), {
      statusCode: 400,
    });
  }

  try {
    const client = getR2Client();
    const commandParams = {
      Bucket: R2_BUCKET,
      Key: key,
    };

    if (fileName) {
      const safeFileName = fileName.replace(/["\r\n]/g, '_');
      commandParams.ResponseContentDisposition = `inline; filename="${safeFileName}"`;
    }

    const command = new GetObjectCommand(commandParams);
    const url = await getSignedUrl(client, command, { expiresIn });

    logStructured('info', 'PRESIGN_URL_GENERATED', {
      bucket: R2_BUCKET,
      key,
      expiresIn,
    });

    return { url, expiresIn };
  } catch (error) {
    throw sanitizeStorageError('GET_DOWNLOAD_URL', error, { bucket: R2_BUCKET, key });
  }
};

/**
 * Delete an object from R2 for controlled cleanup.
 * @param {string} key - R2 object key
 * @returns {Promise<{deleted: boolean, key: string}>}
 */
const deleteFile = async (key) => {
  if (!key) {
    throw Object.assign(new Error('Object key is required for deletion.'), {
      statusCode: 400,
    });
  }

  try {
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
      })
    );

    logStructured('info', 'DELETE_SUCCESS', {
      bucket: R2_BUCKET,
      key,
    });

    return { deleted: true, key };
  } catch (error) {
    throw sanitizeStorageError('DELETE', error, { bucket: R2_BUCKET, key });
  }
};

module.exports = {
  uploadFile,
  getDownloadUrl,
  deleteFile,
  buildObjectKey,
};
