import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { basename, join, resolve } from 'path';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function uploadsDir(dir?: string): string {
  return resolve(dir || 'uploads');
}

/** El tipo se decide por los primeros bytes, nunca por el nombre ni el MIME declarado. */
export function detectImageExtension(buffer: Buffer): string | null {
  const hex = buffer.subarray(0, 8).toString('hex');
  if (hex.startsWith('ffd8ff')) return 'jpg';
  if (hex === '89504e470d0a1a0a') return 'png';
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/**
 * Almacenamiento en disco local (desarrollo). En producción hay que reemplazarlo
 * por un proveedor persistente (Cloudinary o S3), manteniendo `save` y `remove`.
 */
@Injectable()
export class StorageService {
  constructor(private readonly config: ConfigService) {}

  async save(buffer: Buffer): Promise<string> {
    const extension = detectImageExtension(buffer);
    if (!extension) {
      throw new BadRequestException('Sólo se aceptan imágenes JPG, PNG o WEBP');
    }
    const dir = this.dir();
    await mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.${extension}`;
    await writeFile(join(dir, filename), buffer);
    return `${this.baseUrl()}/${filename}`;
  }

  /** Borra el archivo si es propio; las URLs externas se ignoran. */
  async remove(url: string): Promise<void> {
    if (!url.startsWith(`${this.baseUrl()}/`)) return;
    await unlink(join(this.dir(), basename(url))).catch(() => undefined);
  }

  private dir(): string {
    return uploadsDir(this.config.get<string>('UPLOADS_DIR'));
  }

  private baseUrl(): string {
    const api =
      this.config.get<string>('PUBLIC_API_URL') || 'http://localhost:3000';
    return `${api.replace(/\/+$/, '')}/uploads`;
  }
}
