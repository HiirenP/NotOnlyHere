import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import type { ApiErrorBody } from '@notonlyhere/contracts';
import { REQUEST_ID_HEADER } from './request-id.middleware';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { headers: Record<string, string> }>();

    let status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2023') status = HttpStatus.BAD_REQUEST;
      if (exception.code === 'P2025') status = HttpStatus.NOT_FOUND;
    }
    if (exception instanceof SyntaxError) status = HttpStatus.BAD_REQUEST;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;

    const body: ApiErrorBody = {
      type: 'about:blank',
      title: HttpStatus[status] ?? 'Error',
      status,
      code: 'INTERNAL_ERROR',
      requestId: request.headers[REQUEST_ID_HEADER],
    };

    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const payload = exceptionResponse as Record<string, unknown>;
      if (typeof payload.message === 'string') body.detail = payload.message;
      if (typeof payload.code === 'string') body.code = payload.code;
      if (payload.errors && typeof payload.errors === 'object') {
        body.errors = payload.errors as Record<string, string[]>;
      }
    } else if (status === HttpStatus.BAD_REQUEST) {
      body.code = 'INVALID_INPUT';
      body.detail = 'The request could not be processed.';
    } else if (status === HttpStatus.NOT_FOUND) {
      body.code = 'NOT_FOUND';
      body.detail = 'Resource not found.';
    } else if (exception instanceof Error && status === 500) {
      body.detail = 'An unexpected error occurred.';
    }

    response.status(status).json(body);
  }
}
