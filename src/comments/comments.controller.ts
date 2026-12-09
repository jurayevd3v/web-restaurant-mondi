import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  dayRange,
  monthRange,
  weekRange,
  yearRange,
} from '../common/date-range';
import { toPage } from '../common/pagination';
import { Auth } from '../decorators/auth.decorator';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { Comment } from './models/comment.model';

@ApiTags('Comments')
@Controller('comments')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @ApiOperation({
    summary: 'Comment create',
    description:
      'Ochiq. Spamga qarshi: bitta IP dan 10 soniyada 5 ta, daqiqasiga 10 ta.',
  })
  @Throttle({
    medium: { limit: 5, ttl: 10_000 },
    long: { limit: 10, ttl: 60_000 },
  })
  @Post()
  async create(@Body() createDto: CreateCommentDto) {
    return this.commentsService.create(createDto);
  }

  @ApiOperation({ summary: 'Comment view all' })
  @Auth()
  @Get()
  async getAll() {
    return this.commentsService.getAll();
  }

  @ApiOperation({ summary: 'Restaurant comments with rating' })
  @Auth()
  @Get('comment')
  async getComment() {
    return this.commentsService.getComment();
  }

  @ApiOperation({ summary: 'Employee comments with rating' })
  @Auth()
  @Get('employee/:id')
  async getEmployeeComment(@Param('id', ParseIntPipe) id: number) {
    return this.commentsService.getEmployeeComment(id);
  }

  @ApiOperation({ summary: 'Paginate comments' })
  @Auth()
  @Get('/page/:page')
  paginate(@Param('page') pageParam: string, @Query('page') pageQuery: string) {
    return this.commentsService.paginate(toPage(pageQuery ?? pageParam));
  }

  @ApiOperation({ summary: 'Restaurant comments by day (YYYY-MM-DD)' })
  @Auth()
  @Get('comment-day/:day')
  async getCommentDay(@Param('day') day: string) {
    return this.commentsService.getComment(dayRange(day));
  }

  @ApiOperation({ summary: 'Restaurant comments by week (YYYY-MM-DD)' })
  @Auth()
  @Get('comment-week/:day')
  async getCommentWeek(@Param('day') day: string) {
    return this.commentsService.getComment(weekRange(day));
  }

  @ApiOperation({ summary: 'Restaurant comments by month (YYYY-MM)' })
  @Auth()
  @Get('comment-month/:month')
  async getCommentMonth(@Param('month') month: string) {
    return this.commentsService.getComment(monthRange(month));
  }

  @ApiOperation({ summary: 'Restaurant comments by year (YYYY)' })
  @Auth()
  @Get('comment-year/:year')
  async getCommentYear(@Param('year') year: string) {
    return this.commentsService.getComment(yearRange(year));
  }

  @ApiOperation({ summary: 'Employee comments by day' })
  @Auth()
  @Get('employee-day/:id/:day')
  async getEmployeeCommentDay(
    @Param('id', ParseIntPipe) id: number,
    @Param('day') day: string,
  ) {
    return this.commentsService.getEmployeeComment(id, dayRange(day));
  }

  @ApiOperation({ summary: 'Employee comments by week' })
  @Auth()
  @Get('employee-week/:id/:day')
  async getEmployeeCommentWeek(
    @Param('id', ParseIntPipe) id: number,
    @Param('day') day: string,
  ) {
    return this.commentsService.getEmployeeComment(id, weekRange(day));
  }

  @ApiOperation({ summary: 'Employee comments by month' })
  @Auth()
  @Get('employee-month/:id/:month')
  async getEmployeeCommentMonth(
    @Param('id', ParseIntPipe) id: number,
    @Param('month') month: string,
  ) {
    return this.commentsService.getEmployeeComment(id, monthRange(month));
  }

  @ApiOperation({ summary: 'Employee comments by year' })
  @Auth()
  @Get('employee-year/:id/:year')
  async getEmployeeCommentYear(
    @Param('id', ParseIntPipe) id: number,
    @Param('year') year: string,
  ) {
    return this.commentsService.getEmployeeComment(id, yearRange(year));
  }

  @ApiOperation({ summary: 'Comment view by ID' })
  @Auth()
  @Get(':id')
  async getOne(@Param('id', ParseIntPipe) id: number): Promise<Comment> {
    return this.commentsService.getOne(id);
  }

  @ApiOperation({ summary: 'Comment delete by ID' })
  @Auth()
  @Delete(':id')
  async delOne(@Param('id', ParseIntPipe) id: number) {
    return this.commentsService.delOne(id);
  }

  @ApiOperation({ summary: 'Comment update by ID' })
  @Auth()
  @Put(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateCommentDto,
  ) {
    return this.commentsService.update(id, updateDto);
  }
}
