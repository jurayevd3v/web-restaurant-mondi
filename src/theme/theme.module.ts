import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ThemeController, ThemeService } from './theme.controller';
import { SiteTheme, SiteThemeEvent } from './theme.model';

@Module({
  imports: [SequelizeModule.forFeature([SiteTheme, SiteThemeEvent])],
  controllers: [ThemeController],
  providers: [ThemeService],
})
export class ThemeModule {}
