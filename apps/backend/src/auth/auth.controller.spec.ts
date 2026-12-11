import { PATH_METADATA } from '@nestjs/common/constants';
import { AuthController } from './auth.controller';

describe('AuthController routes', () => {
  const routes = Object.getOwnPropertyNames(AuthController.prototype)
    .filter((name) => name !== 'constructor')
    .map((name) => Reflect.getMetadata(PATH_METADATA, AuthController.prototype[name as keyof AuthController]))
    .filter((path): path is string => typeof path === 'string');

  it('offers only sign-in methods that prove who you are', () => {
    expect(routes.sort()).toEqual(['link', 'login', 'logout', 'me', 'telegram']);
  });

  it('has no passwordless role picker (anyone could sign in as staff)', () => {
    expect(routes).not.toContain('role-login');
  });
});
