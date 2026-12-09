import { UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

const maxMb = Number(process.env.IMAGE_MAX_MB) || 10;

/**
 * `image` maydonidagi bitta rasmni qabul qiladi. Hajm cheklangan; fayl turi
 * FilesService da haqiqiy baytlari bo'yicha tekshiriladi.
 */
export const ImageUpload = () =>
  UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: {
        fileSize: maxMb * 1024 * 1024,
        files: 1,
        fields: 20,
        fieldSize: 20 * 1024,
        parts: 25,
      },
    }),
  );
