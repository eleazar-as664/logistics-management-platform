import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  // Upper bound so a huge password cannot be used to burn CPU in argon2.
  @MaxLength(256)
  password!: string;
}
