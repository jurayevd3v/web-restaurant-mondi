import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Employee } from '../employee/models/employee.model';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { Comment } from './models/comment.model';

@Module({
  imports: [SequelizeModule.forFeature([Comment, Employee])],
  controllers: [CommentsController],
  providers: [CommentsService],
})
export class CommentsModule {}
