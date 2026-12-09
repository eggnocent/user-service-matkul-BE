import { UserRole } from '../enums/user-role.enum.js';

export interface User {
  id: number;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  createdAt: Date;
}
