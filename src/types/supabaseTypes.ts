import type { ReactionRow } from '@/repository/reactions';
import { isAfter, isBefore } from 'date-fns';
import { EventTable, History } from 'types/supabase';
import { Tables } from './helpers';
import { Database, Enums } from './supabase-generated.types';

export type FullChallenge = Challenge & {
  stats: ChallengeStatWithUser[];
  group: GroupWithUsers;
};

export type ChallengeStatWithUser = ChallengeStats & {
  fullUser: User;
  meta: ChallengeStatsMeta | null;
};

export type FullKeyHistory = Modify<
  ItemHistory,
  {
    pastUser: User;
    currentUser: User;
    key: Item;
  }
>;

export type DrinkCounter = Drink & {
  count: number;
};

export type FullPayment = Payment & {
  user: User;
  history: History[];
};

export type PaymentHistory = Modify<
  History,
  {
    payment: Payment;
    drink: Drink | null;
    drinkId: string;
  }
>;

export type EventWithGroup = EventTable & {
  fullGroup: Group;
};

/** Members (incl. trials) of the event's group; anyone else only views it (event of a subgroup of their group). */
export const isMemberOfEventGroup = (event: Pick<EventsUserView, 'user_group_role'>) => isGroupMember(event);

export function answerDeadlineExpired(x: EventsUserView) {
  if (!x.answerDeadline) return false;
  return isBefore(x.answerDeadline, Date.now());
}

/** Attendance is not open yet: the event defines a start of the answer period that is still ahead. */
export function answerNotOpenYet(x: Pick<EventsUserView, 'answerStart'>) {
  if (!x.answerStart) return false;
  return isAfter(x.answerStart, Date.now());
}

export function eventInThePast(x: EventsUserView | EventWithGroup) {
  return isBefore(x.endDateTime !== null ? x.endDateTime : x.startingDateTime!, Date.now());
}

export function eventHasStarted(x: EventsUserView | EventWithGroup) {
  return isBefore(x.startingDateTime!, Date.now());
}

/** Nobody can change their answer: the event is cancelled, has begun, or doesn't take answers yet. */
export const answersLocked = (event: EventsUserView) =>
  event.isCancelled || eventInThePast(event) || eventHasStarted(event) || answerNotOpenYet(event);

/** Said yes, in whatever role. */
export const isAttending = (state: EventAttendance | null) =>
  state === 'Attending' || state === 'AttendingAsTrainer' || state === 'AttendingAsTrial';

/** On the waiting list; trial members have a list of their own. */
export const isWaiting = (state: EventAttendance | null) => state === 'Waiting' || state === 'WaitingAsTrial';

export function maxAttendeesExceeded(x: EventsUserView, attendance: Attendance[]) {
  if (!x.maxAttendees) return false;
  return attendance.filter((attendee) => attendee.state === 'Attending').length >= x.maxAttendees && x.maxAttendees > 0;
}

export type FullAttendance = Attendance & {
  user: User;
};

export type FullComment = Modify<
  EventComment,
  {
    user: User;
    userId: string;
    pending: boolean | null;
    // Both are missing in a list kept on the device from before the chat had photos and reactions.
    images?: string[];
    reactions?: ReactionRow[];
  }
> & {
  replies: FullComment[];
};

export type UserWithGroups = User & {
  groups: Group[];
};

export type GroupWithUserRole = Group & {
  user_role: Enums<'GroupRole'>;
};

export type GroupWithMyRole = Group & {
  user_group_role: GroupRole | null;
};

/** Is in the group, in whatever role. Someone who only asked to join is not. */
export const isGroupMember = ({ user_group_role: role }: { user_group_role: GroupRole | null }) =>
  role === 'admin' || role === 'user' || role === 'trial';

export type FullGroupFeature = Tables<'group_features'> & {
  fullGroup: Group;
};

export type EventsUserView = {
  answerDeadline: string | null;
  answerStart: string | null;
  attending_count: number | null;
  created_at: string;
  declined_count: number | null;
  description: string;
  endDateTime: string;
  id: string;
  isCancelled: boolean;
  key: string;
  maxAttendees: number | null;
  max_trial_attendees: number | null;
  meetingDateTime: string | null;
  place: string | null;
  recurrence: Database['public']['Enums']['EventRecurrence'];
  recurrenceEnd: string | null;
  required_items: number[];
  required_item_holder_attending: boolean | null;
  startingDateTime: string;
  title: string;
  group: Group | null;
  user_state: Database['public']['Enums']['EventAttendance'] | null;
  user_group_role: GroupRole | null;
  constellations_enabled: boolean;
  series_id: string | null;
  needs_trainer: boolean;
};

export type EventGroupsView = {
  color: string;
  created_at: string;
  description: string;
  id: string;
  access: Database['public']['Enums']['group_access'];
  name: string;
  parent_group: string | null;
  role: Database['public']['Enums']['GroupRole'] | null;
};

export type ChallengePointsView = {
  avatarUrl: string | null;
  challenge: string;
  displayName: string;
  total_points: number;
  user: string;
};

type Modify<T, R> = Omit<T, keyof R> & R;

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;
type GamesSchema = Database[Extract<keyof Database, 'games'>];

export type GamesTable<
  DefaultSchemaTableNameOrOptions extends
    | keyof (GamesSchema['Tables'] & GamesSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (GamesSchema['Tables'] & GamesSchema['Views'])
    ? (GamesSchema['Tables'] & GamesSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type GamesTableUpdate<
  DefaultSchemaTableNameOrOptions extends keyof GamesSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof GamesSchema['Tables']
    ? GamesSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;
