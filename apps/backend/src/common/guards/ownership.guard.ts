import { assertConversationAccess } from '../conversation-access';
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class ConversationOwnershipGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const conversationId = request.params?.id;

    if (!user) {
      return false;
    }

    if (!conversationId) {
      return true;
    }

    // Everyone is checked, admins too: nobody may open a case they wrote themselves (a staff member
    // writing as a parent). `id` may be the case number ("#A81F42").
    const conversation = await this.prisma.conversation.findUnique({
      where: String(conversationId).startsWith('#') ? { caseId: conversationId } : { id: conversationId },
      select: { studentId: true, recipientRoleId: true },
    });

    if (!conversation) {
      // Throw 404 instead of 403 to prevent IDOR enumeration of cases
      throw new NotFoundException('Murojaat topilmadi');
    }

    assertConversationAccess(conversation, user);
    return true;
  }
}
