const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const COMPLAINT_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/complaints');
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

fs.mkdirSync(COMPLAINT_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(COMPLAINT_UPLOAD_DIR, { recursive: true });
    cb(null, COMPLAINT_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = EXT_BY_MIME[file.mimetype] || '.bin';
    const unique = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    cb(null, `cmp-${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      const err = new Error('Invalid file type. Only JPEG, PNG, WEBP, and GIF images are allowed.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

function uploadComplaintEvidence(req, res, next) {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  upload.single('evidence')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Uploaded image exceeds maximum allowed size (5 MB)' });
    }
    return res.status(err.statusCode || 400).json({ error: err.message || 'Invalid file upload' });
  });
}

module.exports = {
  COMPLAINT_UPLOAD_DIR,
  ALLOWED_MIMES,
  uploadComplaintEvidence,
};
