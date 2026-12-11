import { ConversationCategory } from '@psychology/types';

/** One state machine per Telegram user; which states are reachable depends on the user's role. */
export enum BotState {
  IDLE = 'IDLE',
  // Student, parent or teacher (everyone who is not staff)
  AWAITING_KIND = 'AWAITING_KIND',
  AWAITING_NAME = 'AWAITING_NAME',
  AWAITING_CHILD_NAME = 'AWAITING_CHILD_NAME',
  AWAITING_CLASS = 'AWAITING_CLASS',
  AWAITING_CATEGORY = 'AWAITING_CATEGORY',
  AWAITING_INITIAL_MESSAGE = 'AWAITING_INITIAL_MESSAGE',
  AWAITING_FOLLOWUP_MESSAGE = 'AWAITING_FOLLOWUP_MESSAGE',
  // Staff
  AWAITING_REPLY = 'AWAITING_REPLY',
}

export interface BotSession {
  state: BotState;
  recipientRoleId?: string;
  selectedCategory?: ConversationCategory;
  activeConversationId?: string;
  activeCaseId?: string;
  /** Recipient label of the active conversation, shown in confirmations. */
  activeLabel?: string;
  botMessageIds?: number[];
  /** What the person was doing when the bot stopped to ask who they are. */
  afterProfile?: 'compose' | `reply:${string}`;
  /** Staff only: writing as a parent through the student screens (owner, 2026-12-11). Survives `reset`. */
  asParent?: boolean;
}
