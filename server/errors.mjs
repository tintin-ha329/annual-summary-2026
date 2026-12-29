export class AppError extends Error {
  constructor(code, status, publicMessage, options = {}) {
    super(publicMessage);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.publicMessage = publicMessage;
    this.retryAfter = options.retryAfter;
  }
}

export function internalError(message = '服务器开小差了，请稍后重试。') {
  return new AppError('INTERNAL_ERROR', 500, message);
}
