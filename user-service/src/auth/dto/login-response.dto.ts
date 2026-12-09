import { UserResponseDto } from '../../users/dto/user-response.dto.js';

export class LoginResponseDto {
  accessToken!: string;
  tokenType!: string;
  expiresIn!: number;
  user!: UserResponseDto;
}
