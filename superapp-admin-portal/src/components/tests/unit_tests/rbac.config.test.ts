import { hasAccess } from '../../../config/rbac.config';

describe('hasAccess', () => {
  it.each([['admin'], ['superapp-admin'], ['SuperApp-Admin'], [' admin ']])(
    'allows the group "%s"',
    (group) => {
      expect(hasAccess(['user', group])).toBe(true);
    },
  );

  it('denies users without an admin group', () => {
    expect(hasAccess(undefined)).toBe(false);
    expect(hasAccess([])).toBe(false);
    expect(hasAccess(['user', 'not-admin'])).toBe(false);
  });
});
