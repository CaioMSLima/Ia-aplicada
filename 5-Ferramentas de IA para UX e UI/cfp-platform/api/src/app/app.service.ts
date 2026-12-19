import { Injectable } from '@nestjs/common';
import type { EventDTO, SpeakerDTO } from '@cfp/shared-types';

@Injectable()
export class AppService {
  private readonly submissions: SpeakerDTO[] = [];
  private readonly events: EventDTO[] = [];

  addEvent(event: EventDTO): void {
    this.events.push(event);
  }

  getEvents(): EventDTO[] {
    return [...this.events];
  }

  addSubmission(proposal: SpeakerDTO): void {
    this.submissions.push(proposal);
  }

  getSubmissions(): SpeakerDTO[] {
    return [...this.submissions];
  }

  getData(): { message: string } {
    return ({ message: 'Hello API' });
  }
}
