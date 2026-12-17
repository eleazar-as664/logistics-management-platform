/**
 * Errors raised by domain and application code. They carry a kind, not an HTTP status:
 * the HTTP mapping lives in ApplicationErrorFilter, so use cases stay transport-agnostic.
 */
export type ApplicationErrorKind =
  'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'unprocessable';

export class ApplicationError extends Error {
  constructor(
    readonly kind: ApplicationErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'ApplicationError';
  }
}

export const unauthorized = (message = 'Invalid credentials') =>
  new ApplicationError('unauthorized', message);
export const forbidden = (message = 'Forbidden') => new ApplicationError('forbidden', message);
/** Also used for resources outside the actor's scope, so their existence is not revealed. */
export const notFound = (message = 'Not found') => new ApplicationError('not_found', message);
export const conflict = (message: string) => new ApplicationError('conflict', message);
export const unprocessable = (message: string) => new ApplicationError('unprocessable', message);
