export type Role = 'Admin' | 'User';
export type GameStatus = 'Registration' | 'Drawn' | 'Completed';
export type Entity = 'games' | 'participants' | 'wishes' | 'accounts';
export interface Account {
  id: string;
  login: string;
  role: Role;
}
export interface LoginResponse {
  accessToken: string;
  expiresAt: string;
  account: Account;
}
export interface Game {
  id: string;
  title: string;
  description: string;
  budget: number;
  exchangeDate: string;
  status: GameStatus;
  createdAt: string;
  version: number;
}
export interface Participant {
  id: string;
  gameId: string;
  userAccountId: string;
  displayName: string;
}
export interface Wish {
  id: string;
  participantId: string;
  title: string;
  description: string;
  link: string | null;
  estimatedPrice: number | null;
}
export interface GameRequest {
  title: string;
  description: string | null;
  budget: number;
  exchangeDate: string;
  version?: number;
}
export interface ParticipantRequest {
  gameId: string;
  userAccountId: string;
  displayName: string;
}
export interface WishRequest {
  participantId: string;
  title: string;
  description: string | null;
  link: string | null;
  estimatedPrice: number | null;
}
export interface GameReport {
  id: string;
  title: string;
  status: GameStatus;
  budget: number;
  exchangeDate: string;
  participantCount: number;
  wishCount: number;
  participantsWithWishes: number;
}
export interface ReadinessReport {
  gameId: string;
  participantCount: number;
  participantsWithWishes: number;
  participantsWithoutWishes: number;
  canDraw: boolean;
  namesWithoutWishes: string[] | null;
}
export interface BudgetReport {
  gameId: string;
  budget: number;
  knownPriceCount: number;
  unknownPriceCount: number;
  minimum: number | null;
  maximum: number | null;
  average: number | null;
  overBudgetCount: number;
}
export interface Recipient {
  gameId: string;
  gameTitle: string;
  budget: number;
  exchangeDate: string;
  recipient: Participant;
  wishes: Wish[];
}
export type Row = Game | Participant | Wish | Account;
export const STATUS_LABELS: Record<GameStatus, string> = {
  Registration: 'Набор участников',
  Drawn: 'Жеребьёвка проведена',
  Completed: 'Завершена',
};
export const ENTITY_LABELS: Record<Entity, string> = {
  games: 'Игры',
  participants: 'Участники',
  wishes: 'Пожелания',
  accounts: 'Аккаунты',
};
