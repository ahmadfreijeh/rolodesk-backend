export interface UpsertUserInput {
  email: string;
  name: string;
  roleId: number;
  passwordHash: string;
}
