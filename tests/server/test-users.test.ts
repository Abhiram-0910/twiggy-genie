import { expect, it } from 'vitest';
import { kindOfUser } from '../../scripts/test-users-marks';

const uuid = '3f2b8c1e-5d4a-4c6b-9e7f-0a1b2c3d4e5f';
it.each([
  [`${uuid}@example.invalid`, 'test'], ['journey-1798127211612@example.com', 'test'], ['guest-1798127211612@example.com', 'test'], ['left-1798127211612@example.com', 'test'],
  ['w8-1798127211612@example.com', 'test'], ['test-live-39-a@example.com', 'test'], ['test-live-39-c@example.com', 'person'],
  [`${uuid}@eval.invalid`, 'unsure'], ['veg@demo.twiggy.example', 'demo'],
  ['journey-12@example.com', 'person'], ['guest@example.com', 'person'], ['test@example.com', 'person'], ['tester@example.invalid', 'person'], [`${uuid}@example.invalid.in`, 'person'],
])('%s is %s', (email, kind) => expect(kindOfUser(email).kind).toBe(kind));
