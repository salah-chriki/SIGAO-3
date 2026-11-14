import { describe, expect, it } from 'vitest';
import type { Project } from '@/lib/types';
import { latestRemarkResponse, responseDetails } from '@/lib/remark-responses';

const project = (history: Project['history'], revisions: NonNullable<Project['dao']['revisions']>) =>
  ({ history, dao: { revisions } }) as unknown as Project;

const smReturn = {
  userId: 'sm1',
  from: 'SM' as const,
  comment: 'Compléter le CPS',
  date: '2026-02-05T10:00:00Z' as never,
};
const ceReturn = { userId: 'ce1', from: 'CE' as const, comment: 'Article 12', date: '2026-02-08T10:00:00Z' as never };

describe('responseDetails', () => {
  it('prefixes a reply and records nothing for an empty one', () => {
    expect(responseDetails('  CPS complété ')).toBe('Réponse aux remarques : CPS complété');
    expect(responseDetails('   ')).toBeUndefined();
    expect(responseDetails(undefined)).toBeUndefined();
  });
});

describe('latestRemarkResponse', () => {
  const submitted = (timestamp: string, details?: string) => ({
    timestamp,
    userId: 'st1',
    userName: 'Agent ST',
    action: 'DAO_SUBMITTED_SM',
    stage: 'VALIDATION_SM' as const,
    details,
  });

  it('gives the SM the ST’s reply on the resubmission that followed its return', () => {
    const p = project(
      [submitted('2026-02-01T09:00:00Z'), submitted('2026-02-06T09:00:00Z', 'Réponse aux remarques : CPS complété')],
      [smReturn]
    );
    expect(latestRemarkResponse(p, 'SM')).toMatchObject({ text: 'CPS complété', userName: 'Agent ST' });
  });

  it('is nothing on a first submission, without a reply, or for an old sentence kept in details', () => {
    expect(
      latestRemarkResponse(project([submitted('2026-02-01T09:00:00Z', 'Réponse aux remarques : x')], []), 'SM')
    ).toBeNull();
    expect(latestRemarkResponse(project([submitted('2026-02-06T09:00:00Z')], [smReturn]), 'SM')).toBeNull();
    expect(
      latestRemarkResponse(project([submitted('2026-02-06T09:00:00Z', 'Projet soumis au SM')], [smReturn]), 'SM')
    ).toBeNull();
  });

  it('gives the CE the SM’s reply, whatever reference the transmission carries', () => {
    const p = project(
      [
        {
          timestamp: '2026-02-09T09:00:00Z',
          userId: 'sm1',
          action: 'DAO_SENT_TO_CE Référence: 05/2026',
          stage: 'VALIDATION_CE' as const,
          details: 'Réponse aux remarques : article 12 revu',
        },
      ],
      [ceReturn]
    );
    expect(latestRemarkResponse(p, 'CE')?.text).toBe('article 12 revu');
    expect(latestRemarkResponse(p, 'SM')).toBeNull();
  });
});
