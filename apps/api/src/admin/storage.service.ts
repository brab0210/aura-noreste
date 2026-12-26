import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { basename, join, resolve } from 'path';
import sharp from 'sharp';

/** Peso máximo del archivo que sube el usuario (antes de optimizar). */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
/** Tope de píxeles de entrada: protege la memoria contra imágenes "bomba". */
const MAX_INPUT_PIXELS = 40_000_000;
const WEBP_QUALITY = 80;

export type ImageKind = 'product' | 'avatar';

const PROFILES: Record<ImageKind, { size: number; square: boolean }> = {
  product: { size: 1600, square: false },
  avatar: { size: 512, square: true },
};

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
 * Valida y recomprime: corrige la orientación EXIF, descarta metadatos (GPS incluido),
 * achica sin agrandar y convierte a WebP. Un producto queda con lado mayor <= 1600 px;
 * un avatar, recortado a cuadrado de 512 px.
 */
export async function optimizeImage(
  buffer: Buffer,
  kind: ImageKind = 'product',
): Promise<Buffer> {
  if (!detectImageExtension(buffer)) {
    throw new BadRequestException('Sólo se aceptan imágenes JPG, PNG o WEBP');
  }
  const { size, square } = PROFILES[kind];
  try {
    return await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: size,
        height: size,
        fit: square ? 'cover' : 'inside',
        withoutEnlargement: !square,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    throw new BadRequestException(
      'La imagen está dañada o es demasiado grande',
    );
  }
}

/**
 * Almacenamiento de imágenes. `STORAGE_DRIVER=local` (por defecto) escribe en disco,
 * sólo para desarrollo: en Render el disco se pierde en cada deploy. `cloudinary` sube
 * a la nube. En ambos casos la imagen se optimiza antes de guardarse.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private cloudinaryReady = false;

  constructor(private readonly config: ConfigService) {}

  async save(buffer: Buffer, kind: ImageKind = 'product'): Promise<string> {
    const optimized = await optimizeImage(buffer, kind);
    return this.driver() === 'cloudinary'
      ? this.saveCloudinary(optimized, kind)
      : this.saveLocal(optimized);
  }

  /** Borra el archivo si es propio; las URLs externas se ignoran. */
  async remove(url: string): Promise<void> {
    const publicId = this.cloudinaryPublicId(url);
    if (publicId) {
      this.initCloudinary();
      await cloudinary.uploader
        .destroy(publicId, { invalidate: true })
        .catch((err: unknown) =>
          this.logger.warn(`No se pudo borrar ${publicId}: ${String(err)}`),
        );
      return;
    }
    if (!url.startsWith(`${this.baseUrl()}/`)) return;
    await unlink(join(this.dir(), basename(url))).catch(() => undefined);
  }

  private driver(): 'local' | 'cloudinary' {
    return this.config.get<string>('STORAGE_DRIVER') === 'cloudinary'
      ? 'cloudinary'
      : 'local';
  }

  private async saveLocal(buffer: Buffer): Promise<string> {
    const dir = this.dir();
    await mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.webp`;
    await writeFile(join(dir, filename), buffer);
    return `${this.baseUrl()}/${filename}`;
  }

  private saveCloudinary(buffer: Buffer, kind: ImageKind): Promise<string> {
    this.initCloudinary();
    return new Promise((resolveUpload, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: `aura-noreste/${kind}`,
            public_id: randomUUID(),
            resource_type: 'image',
            overwrite: false,
          },
          (error, result) => {
            if (error || !result) {
              this.logger.error(
                `Falló la subida a Cloudinary: ${error?.message ?? 'respuesta vacía'}`,
              );
              reject(new BadRequestException('No se pudo guardar la imagen'));
              return;
            }
            resolveUpload(result.secure_url);
          },
        )
        .end(buffer);
    });
  }

  private initCloudinary(): void {
    if (this.cloudinaryReady) return;
    const cloud_name = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const api_key = this.config.get<string>('CLOUDINARY_API_KEY');
    const api_secret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloud_name || !api_key || !api_secret) {
      throw new Error(
        'STORAGE_DRIVER=cloudinary requiere CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET',
      );
    }
    cloudinary.config({ cloud_name, api_key, api_secret, secure: true });
    this.cloudinaryReady = true;
  }

  /** `https://res.cloudinary.com/<cloud>/image/upload/v123/aura-noreste/product/<id>.webp` -> `aura-noreste/product/<id>`. */
  private cloudinaryPublicId(url: string): string | null {
    const cloud = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    if (!cloud) return null;
    const prefix = `https://res.cloudinary.com/${cloud}/image/upload/`;
    if (!url.startsWith(prefix)) return null;
    const rest = url.slice(prefix.length).replace(/^v\d+\//, '');
    return rest.replace(/\.[a-z0-9]+$/i, '') || null;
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
