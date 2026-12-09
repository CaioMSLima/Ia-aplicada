import { Injectable } from '@nestjs/common';
import type { SpeakerDTO } from '@cfp/shared-types';

@Injectable()
export class AppService {
  private readonly submissions: SpeakerDTO[] = [];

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
