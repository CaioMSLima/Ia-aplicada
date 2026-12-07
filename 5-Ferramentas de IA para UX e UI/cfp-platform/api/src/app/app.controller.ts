import { Body, Controller, Get, Post, ValidationPipe } from '@nestjs/common';
import { SpeakerDTO } from '@cfp/shared-types';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getData() {
    return this.appService.getData();
  }

  @Post('cfp/submissions')
  submitProposal(
    @Body(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: true,
      }),
    )
    _proposal: SpeakerDTO,
  ) {
    return { received: true };
  }
}
