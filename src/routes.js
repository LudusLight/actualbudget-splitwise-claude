const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const db = require('./db');
const actual = require('./actual');
const { extractReceipt } = require('./extract');
const { isWorkerRunning } = require('./worker');
const authMiddleware = require('./auth');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const router = express.Router();

router.post('/receipt', authMiddleware, upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided' });
  }
  if (!ALLOWED_TYPES.includes(req.file.mimetype)) {
    return res.status(400).json({ error: `Unsupported image type: ${req.file.mimetype}` });
  }

  const id = crypto.randomUUID();
  const imageHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');

  db.createJob(id, req.file.buffer, req.file.mimetype, imageHash);

  res.status(202).json({ job_id: id });
});

router.get('/receipt/:job_id', authMiddleware, (req, res) => {
  const job = db.getJob(req.params.job_id);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }

  const response = {
    job_id: job.id,
    status: job.status,
    attempts: job.attempts,
    created_at: job.created_at,
    updated_at: job.updated_at,
  };

  if (job.status === 'completed' && job.result) {
    response.result = JSON.parse(job.result);
  }
  if (job.status === 'failed' && job.error) {
    response.error = job.error;
  }

  res.json(response);
});

router.post('/receipt/dry-run', authMiddleware, upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided' });
  }
  if (!ALLOWED_TYPES.includes(req.file.mimetype)) {
    return res.status(400).json({ error: `Unsupported image type: ${req.file.mimetype}` });
  }

  try {
    const categories = await actual.getCategories();
    const result = await extractReceipt(req.file.buffer, req.file.mimetype, categories);
    res.json(result);
  } catch (err) {
    console.error('Dry-run extraction failed:', err.message);
    res.status(500).json({ error: 'Extraction failed', details: err.message });
  }
});

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    queue_depth: db.queueDepth(),
    worker_running: isWorkerRunning(),
    last_sync_time: actual.getLastSyncTime(),
  });
});

module.exports = router;
