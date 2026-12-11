import { TelegramController } from './telegram.controller';
import { TelegramService } from './telegram.service';

describe('Telegram webhook', () => {
  const mockRes = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() });

  it('delegates webhook updates to TelegramService with the path', async () => {
    const service = { handleWebhook: jest.fn() };
    const controller = new TelegramController(service as unknown as TelegramService);
    const req = { body: { update_id: 1 } };
    const res = mockRes();
    await controller.handleWebhook('bot', req as never, res as never);
    expect(service.handleWebhook).toHaveBeenCalledWith('bot', req, res);
  });

  it.each(['bot', 'student', 'staff'])('acknowledges %s safely while the bot is dormant or polling', (path) => {
    const service = new TelegramService({ get: jest.fn() } as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    const res = mockRes();
    service.handleWebhook(path, {} as never, res as never);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ ok: true, status: 'dormant_or_polling' });
  });

  it('never routes the retired staff path to the bot', () => {
    const service = new TelegramService({ get: jest.fn() } as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    const handler = jest.fn();
    (service as any).webhook = handler;
    const res = mockRes();
    service.handleWebhook('staff', {} as never, res as never);
    expect(handler).not.toHaveBeenCalled();
    service.handleWebhook('bot', {} as never, res as never);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
