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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ALL_ADMIN_ROLES } from '../admin/admin-roles';
import {
  dayRange,
  monthRange,
  weekRange,
  yearRange,
} from '../common/date-range';
import { toPage } from '../common/pagination';
import { Auth } from '../decorators/auth.decorator';
import { AuthUser, CurrentUser } from '../decorators/current-user.decorator';
import { OptionalJwtAuthGuard } from '../guards/optional-jwt-auth.guard';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { EmployeeService } from './employee.service';

const isAdmin = (user?: AuthUser) =>
  !!user && ALL_ADMIN_ROLES.includes(user.role);

@ApiTags('Employee')
@Controller('employee')
export class EmployeeController {
  constructor(private readonly employeeService: EmployeeService) {}

  @ApiOperation({ summary: 'Employee create' })
  @Auth()
  @Post()
  async create(@Body() createDto: CreateEmployeeDto) {
    return this.employeeService.create(createDto);
  }

  @ApiOperation({
    summary: 'Employee view all',
    description:
      "Ochiq. Admin tokeni bilan to'liq ma'lumot, tokensiz faqat id, ism, lavozim va baho.",
  })
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  async getAll(@CurrentUser() user?: AuthUser) {
    return this.employeeService.getAll(isAdmin(user));
  }

  @ApiOperation({ summary: 'Paginate employee' })
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @Get('/page/:page')
  paginate(
    @Param('page') pageParam: string,
    @Query('page') pageQuery: string,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.employeeService.paginate(
      toPage(pageQuery ?? pageParam),
      isAdmin(user),
    );
  }

  @ApiOperation({ summary: 'Employee filter by comment view all' })
  @Auth()
  @Get('day/:day')
  async getDay(@Param('day') day: string) {
    return this.employeeService.getStats(dayRange(day));
  }

  @ApiOperation({ summary: 'Employee filter by comment view all' })
  @Auth()
  @Get('week/:day')
  async getWeek(@Param('day') day: string) {
    return this.employeeService.getStats(weekRange(day));
  }

  @ApiOperation({ summary: 'Employee filter by comment view all' })
  @Auth()
  @Get('month/:month')
  async getMonth(@Param('month') month: string) {
    return this.employeeService.getStats(monthRange(month));
  }

  @ApiOperation({ summary: 'Employee filter by comment view all' })
  @Auth()
  @Get('year/:year')
  async getYear(@Param('year') year: string) {
    return this.employeeService.getStats(yearRange(year));
  }

  @ApiOperation({ summary: 'Employee view by ID' })
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  async getOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.employeeService.getOne(id, isAdmin(user));
  }

  @ApiOperation({ summary: 'Employee delete by ID' })
  @Auth()
  @Delete(':id')
  async delOne(@Param('id', ParseIntPipe) id: number) {
    return this.employeeService.delOne(id);
  }

  @ApiOperation({ summary: 'Employee update by ID' })
  @Auth()
  @Put(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateEmployeeDto,
  ) {
    return this.employeeService.update(id, updateDto);
  }
}
