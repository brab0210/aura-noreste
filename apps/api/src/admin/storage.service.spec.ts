jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));
import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { optimizeImage } from './storage.service';

const jpeg = (width: number, height: number) =>
  sharp({
    create: { width, height, channels: 3, background: '#526451' },
  })
    .withExif({ IFD0: { Copyright: 'privado' } })
    .jpeg()
    .toBuffer();

describe('optimizeImage', () => {
  it('convierte a WebP y limita el lado mayor de un producto a 1600 px', async () => {
    const out = await optimizeImage(await jpeg(3200, 2000), 'product');
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(1000);
  });

  it('no agranda una imagen chica', async () => {
    const out = await optimizeImage(await jpeg(400, 300), 'product');
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([400, 300]);
  });

  it('recorta el avatar a un cuadrado de 512 px', async () => {
    const out = await optimizeImage(await jpeg(1000, 600), 'avatar');
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([512, 512]);
  });

  it('descarta los metadatos EXIF', async () => {
    const out = await optimizeImage(await jpeg(800, 600));
    expect((await sharp(out).metadata()).exif).toBeUndefined();
  });

  it('rechaza lo que no es una imagen JPG, PNG o WEBP', async () => {
    await expect(
      optimizeImage(Buffer.from('<svg onload=x>')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza una imagen dañada', async () => {
    const broken = Buffer.concat([
      Buffer.from('ffd8ffe0', 'hex'),
      Buffer.alloc(32),
    ]);
    await expect(optimizeImage(broken)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
