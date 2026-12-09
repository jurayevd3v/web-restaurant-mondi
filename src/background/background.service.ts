import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { FilesService } from '../files/files.service';
import { Background } from './models/background.model';

@Injectable()
export class BackgroundService {
  constructor(
    @InjectModel(Background) private readonly repo: typeof Background,
    private readonly fileService: FilesService,
  ) {}

  /** Fon rasmi bitta bo'ladi: yangisi saqlangach, eskilari o'chiriladi. */
  async create(image: Express.Multer.File) {
    const image_name = await this.fileService.createFile(image);
    let background: Background;
    try {
      background = await this.repo.create({ image: image_name });
    } catch (error) {
      await this.fileService.deleteFile(image_name);
      throw error;
    }

    const old = await this.repo.findAll({
      where: { id: { [Op.ne]: background.id } },
    });
    await this.repo.destroy({ where: { id: old.map((b) => b.id) } });
    await Promise.all(old.map((b) => this.fileService.deleteFile(b.image)));

    return { message: 'Image created', background };
  }

  async getAll() {
    return this.repo.findAll();
  }

  async getOne(id: number): Promise<Background> {
    const background = await this.repo.findByPk(id);
    if (!background) throw new NotFoundException('Rasm topilmadi');
    return background;
  }

  async delOne(id: number) {
    const background = await this.getOne(id);
    await background.destroy();
    await this.fileService.deleteFile(background.image);
    return { message: 'Image deleted' };
  }
}
