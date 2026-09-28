import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Log full error internally
  logger.error(`[ErrorHandler] ${req.method} ${req.originalUrl} failed:`, {
    message: err.message,
    stack: process.env.NODE_ENV !== 'production' ? err.stack : undefined,
  });

  // Handle Zod Validation Errors
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation error',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
    return;
  }

  // Handle Known Domain / State Transition Errors
  if (err.message && err.message.includes('Invalid state transition')) {
    res.status(400).json({
      error: err.message,
    });
    return;
  }

  if (err.message && err.message.includes('not found')) {
    res.status(404).json({
      error: err.message,
    });
    return;
  }

  if (err.message && (err.message.includes('Phone number') || err.message.includes('normalize phone'))) {
    res.status(400).json({
      error: err.message,
    });
    return;
  }

  // Safe production error response (hide secrets / internals)
  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
}
