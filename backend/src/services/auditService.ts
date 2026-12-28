import type { AuditLogDto, AuditLogEntity } from '../domain/types.js';
import { toAuditLogDto } from '../domain/types.js';
import type {
  AuditLogFilter,
  CreateAuditLogInput,
  IRepositoryRegistry,
} from '../repositories/interfaces.js';

export class AuditService {
  constructor(private readonly repos: IRepositoryRegistry) {}

  public async record(input: CreateAuditLogInput): Promise<AuditLogEntity> {
    return this.repos.insertAuditLog(input);
  }

  public async list(filter: AuditLogFilter): Promise<AuditLogDto[]> {
    const entries = await this.repos.listAuditLogs(filter);
    return entries.map(toAuditLogDto);
  }
}
