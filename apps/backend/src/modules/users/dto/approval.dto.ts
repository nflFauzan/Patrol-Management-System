import { IsString, IsNotEmpty, IsOptional, IsEnum, IsNumber, Min } from 'class-validator';
import { Division, SecurityRank } from '@patrol/types';

export class ApproveUserPayloadDto {
  @IsString()
  @IsNotEmpty({ message: 'Role wajib dipilih.' })
  roleId!: string;

  @IsEnum(Division, { message: 'Divisi tidak valid.' })
  division!: Division;

  @IsString()
  @IsNotEmpty({ message: 'Area penempatan wajib dipilih.' })
  siteId!: string;

  @IsEnum(SecurityRank)
  @IsOptional()
  securityRank?: SecurityRank | null;

  @IsNumber()
  @Min(0)
  @IsOptional()
  gajiPokok?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  tunjangan?: number;
}

export class RejectUserPayloadDto {
  @IsString()
  @IsNotEmpty({ message: 'Alasan penolakan wajib diisi.' })
  reason!: string;
}
