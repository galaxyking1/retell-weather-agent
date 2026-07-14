/**
 * Optional Retell request signature verification.
 * Docs: https://docs.retellai.com/build/single-multi-prompt/custom-function
 */

const logger = require('../logger');

let Retell;
try {
  // Lazy optional — verification only when RETELL_API_KEY is set
  ({ Retell } = require('retell-sdk'));
} catch {
  Retell = null;
}

/**
 * Capture raw body for signature verification while still parsing JSON.
 * Must be used with express.json({ verify: captureRawBody }).
 */
function captureRawBody(req, _res, buf) {
  if (buf?.length) {
    req.rawBody = buf.toString('utf8');
  }
}

function shouldRequireSignature() {
  return process.env.REQUIRE_RETELL_SIGNATURE === 'true';
}

/**
 * Express middleware: verify X-Retell-Signature when configured.
 * Skips verification for health/stats/static paths (applied only to webhook routes).
 */
function verifyRetellSignature(req, res, next) {
  const requireSig = shouldRequireSignature();
  const apiKey = process.env.RETELL_API_KEY;
  const signature = req.headers['x-retell-signature'];

  // Optional shared secret for curl/manual tests (not used by Retell)
  const webhookSecret = process.env.WEBHOOK_SECRET;
  if (webhookSecret) {
    const provided = req.headers['x-webhook-secret'] || req.headers['authorization']?.replace(/^Bearer\s+/i, '');
    if (provided === webhookSecret) {
      return next();
    }
  }

  if (!apiKey || !Retell) {
    if (requireSig) {
      logger.error('Signature required but RETELL_API_KEY / retell-sdk missing');
      return res.status(503).json({
        success: false,
        message: 'Webhook authentication is not configured.',
      });
    }
    return next();
  }

  if (!signature) {
    if (requireSig) {
      logger.warn('Missing X-Retell-Signature', { path: req.path });
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    // Dev mode: allow unsigned requests (curl, smoke tests)
    return next();
  }

  const raw = req.rawBody || JSON.stringify(req.body || {});
  try {
    const valid = Retell.verify(raw, apiKey, signature);
    if (!valid) {
      logger.warn('Invalid Retell signature', { path: req.path });
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    return next();
  } catch (err) {
    logger.error('Signature verification error', { error: err.message });
    if (requireSig) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    return next();
  }
}

module.exports = { captureRawBody, verifyRetellSignature };
