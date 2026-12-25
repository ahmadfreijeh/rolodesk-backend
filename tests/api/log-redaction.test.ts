import { describe, expect, it } from 'vitest';
import { redactSecrets } from '../../src/lib/logger.js';

describe('redactSecrets', () => {
  it('hides password keys at the top level', () => {
    expect(
      redactSecrets({
        email: 'a@b.c',
        password: 'p1',
        newPassword: 'p2',
        currentPassword: 'p3',
        passwordHash: 'h',
      }),
    ).toEqual({
      email: 'a@b.c',
      password: '[Redacted]',
      newPassword: '[Redacted]',
      currentPassword: '[Redacted]',
      passwordHash: '[Redacted]',
    });
  });

  it('hides password keys at any depth, in objects and arrays', () => {
    const input = {
      req: { body: { user: { password: 'p1', name: 'Ann' } } },
      users: [
        { passwordHash: 'h1' },
        [{ newPassword: 'p2' }],
        { profile: { currentPassword: 'p3' } },
      ],
    };

    expect(redactSecrets(input)).toEqual({
      req: { body: { user: { password: '[Redacted]', name: 'Ann' } } },
      users: [
        { passwordHash: '[Redacted]' },
        [{ newPassword: '[Redacted]' }],
        { profile: { currentPassword: '[Redacted]' } },
      ],
    });
  });

  it('does not change the input', () => {
    const input = { password: 'p1' };
    redactSecrets(input);

    expect(input).toEqual({ password: 'p1' });
  });
});
