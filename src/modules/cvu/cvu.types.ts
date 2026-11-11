export enum Bank {
  A = 'A',
  B = 'B',
}

export enum PersonType {
  F = 'F',
  J = 'J',
}

export interface CreateCvuInput {
  ownerName: string;
  cuit: string;
  personType: PersonType;
  pspCode: string;
}

export interface StoredCvuInput extends CreateCvuInput {
  bank: Bank;
  cvu: string;
}

export interface Cvu extends StoredCvuInput {
  id: string;
  createdAt: Date;
}

export interface CvuRepositoryInterface {
  create(input: StoredCvuInput): Promise<Cvu>;
  assignAlias(bank: Bank, cvu: string, alias: string): Promise<{ cvu: string; alias: string } | null>;
}

export class CvuCollisionError extends Error {}

export class AliasAlreadyTakenError extends Error {}
