import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Observable, concatMap } from 'rxjs';
import { Repository } from 'typeorm';
import { AdminAuditLog } from './audit-log.entity';

interface AuditedRequest {
  method: string;
  originalUrl: string;
  body?: Record<string, unknown>;
  user: { id: string };
}

/** Registra cada acción de escritura del backoffice que terminó bien. */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    @InjectRepository(AdminAuditLog)
    private readonly logRepo: Repository<AdminAuditLog>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuditedRequest>();
    if (request.method === 'GET') return next.handle();

    return next.handle().pipe(
      concatMap(async (result: unknown) => {
        try {
          await this.logRepo.insert({
            actorId: request.user.id,
            method: request.method,
            path: request.originalUrl.slice(0, 300),
            payload: (request.body ?? null) as never,
          });
        } catch (err) {
          // La acción ya se aplicó: no se le devuelve un error al admin.
          this.logger.error(
            `No se pudo auditar ${request.method} ${request.originalUrl}`,
            err as Error,
          );
        }
        return result;
      }),
    );
  }
}
