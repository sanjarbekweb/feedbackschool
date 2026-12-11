import { METHOD_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { ConversationsController } from './conversations.controller';

describe('ConversationsController routes', () => {
  it('cannot create a case over HTTP (cases are opened only by the person, through the bot)', () => {
    const methods = Object.getOwnPropertyNames(ConversationsController.prototype)
      .filter((name) => name !== 'constructor')
      .map((name) => Reflect.getMetadata(METHOD_METADATA, ConversationsController.prototype[name as keyof ConversationsController]))
      .filter((method) => method !== undefined);
    expect(methods).not.toContain(RequestMethod.POST);
    expect(methods).toEqual(expect.arrayContaining([RequestMethod.GET, RequestMethod.PATCH]));
  });
});
