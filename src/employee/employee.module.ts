import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Comment } from '../comments/models/comment.model';
import { EmployeeController } from './employee.controller';
import { EmployeeService } from './employee.service';
import { Employee } from './models/employee.model';

@Module({
  imports: [SequelizeModule.forFeature([Employee, Comment])],
  controllers: [EmployeeController],
  providers: [EmployeeService],
})
export class EmployeeModule {}
