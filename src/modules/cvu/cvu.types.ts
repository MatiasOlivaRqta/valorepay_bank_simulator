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
}

export class CvuCollisionError extends Error {}
