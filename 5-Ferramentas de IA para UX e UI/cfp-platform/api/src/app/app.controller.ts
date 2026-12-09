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

  @Get('cfp/submissions')
  getSubmissions(): SpeakerDTO[] {
    return this.appService.getSubmissions();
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
    proposal: SpeakerDTO,
  ) {
    this.appService.addSubmission(proposal);
    return { received: true };
  }
}
