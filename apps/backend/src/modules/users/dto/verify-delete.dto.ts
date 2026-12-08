import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class VerifyDeleteDto {
  @IsString()
  @IsOptional()
  adminId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Target user wajib diisi.' })
  targetUserId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Password konfirmasi admin wajib diisi.' })
  passwordConfirm!: string;
}
