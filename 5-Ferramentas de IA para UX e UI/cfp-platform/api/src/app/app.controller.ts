import { Body, Controller, Get, Post, ValidationPipe } from '@nestjs/common';
import { EventDTO, SpeakerDTO } from '@cfp/shared-types';
import { AppService } from './app.service';

const validateBody = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  forbidUnknownValues: true,
});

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

  @Get('events')
  getEvents(): EventDTO[] {
    return this.appService.getEvents();
  }

  @Post('events')
  createEvent(@Body(validateBody) event: EventDTO) {
    this.appService.addEvent(event);
    return { received: true };
  }

  @Post('cfp/submissions')
  submitProposal(@Body(validateBody) proposal: SpeakerDTO) {
    this.appService.addSubmission(proposal);
    return { received: true };
  }
}
