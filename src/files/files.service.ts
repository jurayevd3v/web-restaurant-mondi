import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join, resolve, sep } from 'path';

/** Rasmlar papkasi. Standart: loyiha ildizidagi `uploads` (avvalgi joyi). */
export const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ? resolve(process.env.UPLOAD_DIR)
  : resolve(__dirname, '..', '..', 'uploads');

/** Biz yaratgan fayl nomi: uuid + kengaytma. Boshqa ko'rinishdagi nom o'chirilmaydi. */
const FILE_NAME_REGEX = /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;

type ImageExt = 'jpg' | 'png' | 'webp' | 'gif' | 'heic' | 'avif';

const HEIF_BRANDS = [
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'mif1',
  'msf1',
];
const AVIF_BRANDS = ['avif', 'avis'];

/** Fayl turini kengaytma yoki Content-Type ga emas, haqiqiy baytlariga qarab aniqlaydi. */
export function detectImage(buf: Buffer): ImageExt | null {
  if (!buf || buf.length < 12) return null;
  const ascii = (a: number, b: number) => buf.subarray(a, b).toString('latin1');
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'png';
  }
  if (ascii(0, 4) === 'GIF8') return 'gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(4, 8) === 'ftyp') {
    // iPhone rasmlari (HEIC) va AVIF
    const brand = ascii(8, 12);
    if (HEIF_BRANDS.includes(brand)) return 'heic';
    if (AVIF_BRANDS.includes(brand)) return 'avif';
  }
  return null;
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  /** Rasmni tekshirib saqlaydi va fayl nomini qaytaradi. */
  async createFile(file?: Express.Multer.File): Promise<string> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Rasm yuborilmadi (maydon nomi: image)');
    }
    const ext = detectImage(file.buffer);
    if (!ext) {
      throw new BadRequestException(
        'Faqat JPG, PNG, WEBP, GIF, HEIC yoki AVIF rasm yuklash mumkin',
      );
    }
    await mkdir(UPLOAD_ROOT, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(join(UPLOAD_ROOT, name), file.buffer, { mode: 0o644 });
    return name;
  }

  /** Faylni o'chiradi. Nom shubhali bo'lsa yoki fayl yo'q bo'lsa jim o'tadi. */
  async deleteFile(fileName?: string | null): Promise<void> {
    if (!fileName || !FILE_NAME_REGEX.test(fileName)) return;
    const full = resolve(UPLOAD_ROOT, fileName);
    if (!full.startsWith(UPLOAD_ROOT + sep)) return;
    await unlink(full).catch((e) => {
      if (e?.code !== 'ENOENT') {
        this.logger.warn(`Faylni o'chirib bo'lmadi: ${fileName}`);
      }
    });
  }
}
