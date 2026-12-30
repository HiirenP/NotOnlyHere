import { Controller, NotFoundException, Post } from '@nestjs/common';

@Controller('internal/outbox')
export class OutboxController {
  @Post('noop')
  emitNoop() {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Not found.' });
  }
}
