import { SpeakerDTO } from '@cfp/shared-types';
import { validateSync } from 'class-validator';

const proposal = {
  name: 'Ana Silva',
  email: 'ana@example.com',
  title: 'Testing APIs',
  abstract: 'Practical examples of API testing.',
};

describe('SpeakerDTO', () => {
  it('accepts a complete proposal', () => {
    expect(validateSync(Object.assign(new SpeakerDTO(), proposal))).toEqual([]);
  });

  it.each([
    ['name', undefined],
    ['email', 'invalid'],
    ['title', 123],
    ['abstract', '   '],
  ])('rejects an invalid %s', (key, value) => {
    const dto = Object.assign(new SpeakerDTO(), proposal, { [key]: value });
    expect(validateSync(dto).map(({ property }) => property)).toEqual([key]);
  });
});
