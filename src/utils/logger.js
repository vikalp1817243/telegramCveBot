const pino = require("pino");

const TELEGRAM_TOKEN_URL_RE = /bot\d+:[A-Za-z0-9_-]+/g;

function redactSecrets(str) {
  if (typeof str !== "string") return str;
  let out = str.replace(TELEGRAM_TOKEN_URL_RE, "bot[REDACTED]");
  for (const key of ["TELEGRAM_BOT_TOKEN", "NVD_API_KEY", "GEMINI_API_KEY"]) {
    const secret = process.env[key];
    if (secret && secret.length >= 6) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  return out;
}

function sanitizeAxiosConfig(config) {
  if (!config || typeof config !== "object") return config;
  return {
    ...config,
    url: redactSecrets(config.url),
  };
}

function sanitizeRequest(req) {
  if (!req || typeof req !== "object") return req;
  const next = { ...req };
  if (next.path) next.path = redactSecrets(next.path);
  if (next.href) next.href = redactSecrets(next.href);
  if (next.uri && typeof next.uri === "object") {
    next.uri = {
      ...next.uri,
      path: redactSecrets(next.uri.path),
      pathname: redactSecrets(next.uri.pathname),
      href: redactSecrets(next.uri.href),
    };
  }
  return next;
}

function sanitizeError(err) {
  if (typeof err === "string") return redactSecrets(err);
  if (!err || typeof err !== "object") return err;

  const serialized =
    err instanceof Error ? pino.stdSerializers.err(err) : { ...err };

  if (serialized.message) serialized.message = redactSecrets(serialized.message);
  if (serialized.stack) serialized.stack = redactSecrets(serialized.stack);
  if (serialized.config) {
    serialized.config = sanitizeAxiosConfig(serialized.config);
  }
  if (serialized.request) {
    serialized.request = sanitizeRequest(serialized.request);
  }
  if (serialized.response && typeof serialized.response === "object") {
    serialized.response = {
      ...serialized.response,
      config: sanitizeAxiosConfig(serialized.response.config),
      request: sanitizeRequest(serialized.response.request),
    };
  }
  return serialized;
}

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "apiKey",
      "*.apiKey",
      "err.config.headers.apiKey",
      'err.config.headers["x-goog-api-key"]',
      "err.config.headers.Authorization",
      "err.config.headers.authorization",
      "err.request._header",
      "err.response.config.headers.apiKey",
      'err.response.config.headers["x-goog-api-key"]',
      "err.response.request._header",
      "error.config.headers.apiKey",
      'error.config.headers["x-goog-api-key"]',
      "error.config.headers.Authorization",
      "error.config.headers.authorization",
    ],
    censor: "[REDACTED]",
  },
  serializers: {
    err: sanitizeError,
    error: sanitizeError,
  },
});

module.exports = logger;
