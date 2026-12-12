import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

/**
 * Global filter that converts unhandled PostgreSQL syntax/constraint errors
 * (e.g., 22P02 invalid UUID input syntax) into clean 4xx HTTP responses
 * instead of leaking HTTP 500 Internal Server Error.
 */
@Catch()
export class PostgresExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PostgresExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<any>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      return response.status(status).send(
        typeof body === 'string'
          ? { statusCode: status, message: body }
          : body,
      );
    }

    const pgErr = exception as { code?: string; message?: string; detail?: string } | null;
    if (pgErr?.code === '22P02') {
      return response.status(HttpStatus.BAD_REQUEST).send({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'Format ID tidak valid atau data tidak ditemukan.',
      });
    }

    if (pgErr?.code === '23503') {
      return response.status(HttpStatus.CONFLICT).send({
        statusCode: HttpStatus.CONFLICT,
        error: 'Conflict',
        message: 'Data masih digunakan oleh catatan operasional lain sehingga tidak dapat dihapus.',
      });
    }

    if (pgErr?.code === '23505') {
      return response.status(HttpStatus.CONFLICT).send({
        statusCode: HttpStatus.CONFLICT,
        error: 'Conflict',
        message: 'Data unik yang sama sudah terdaftar di sistem.',
      });
    }

    this.logger.error(
      `Unhandled exception: ${pgErr?.message || String(exception)}`,
      (exception as any)?.stack,
    );

    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).send({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.',
    });
  }
}
