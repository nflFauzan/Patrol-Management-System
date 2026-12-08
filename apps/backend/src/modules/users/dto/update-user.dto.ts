import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsArray,
  IsEmail,
  IsInt,
  Matches,
  Min,
  Max,
  MinLength,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserRole, Division, SecurityRank } from '@patrol/types';

const emptyToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class UpdateUserDto {
  @Transform(emptyToUndefined)
  @IsString()
  @MinLength(8, { message: 'Password baru minimal 8 karakter.' })
  @IsOptional()
  password?: string;

  @Transform(emptyToUndefined)
  @IsString()
  @MinLength(3, { message: 'Nama lengkap minimal 3 karakter.' })
  @MaxLength(150, { message: 'Nama lengkap maksimal 150 karakter.' })
  @IsOptional()
  fullName?: string;

  @Transform(emptyToUndefined)
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @IsOptional()
  email?: string;

  @Transform(emptyToUndefined)
  @IsString()
  @Matches(/^[0-9+\-\s()]{8,20}$/, {
    message: 'Nomor telepon harus 8-20 digit angka/simbol telepon yang valid.',
  })
  @IsOptional()
  phone?: string;

  @IsEnum(UserRole, { message: 'Role akses tidak valid.' })
  @IsOptional()
  role?: UserRole;

  @IsEnum(Division, { message: 'Divisi operasional tidak valid.' })
  @IsOptional()
  division?: Division;

  @IsEnum(SecurityRank, { message: 'Pangkat security tidak valid.' })
  @IsOptional()
  securityRank?: SecurityRank | null;

  @IsInt({ message: 'Jam kerja per hari harus berupa bilangan bulat.' })
  @Min(1, { message: 'Jam kerja per hari minimal 1 jam.' })
  @Max(24, { message: 'Jam kerja per hari maksimal 24 jam.' })
  @IsOptional()
  workingHoursPerDay?: number;

  @IsNumber({}, { message: 'Gaji pokok harus berupa angka.' })
  @Min(0, { message: 'Gaji pokok tidak boleh negatif.' })
  @IsOptional()
  gajiPokok?: number;

  @IsNumber({}, { message: 'Tunjangan harus berupa angka.' })
  @Min(0, { message: 'Tunjangan tidak boleh negatif.' })
  @IsOptional()
  tunjangan?: number;

  @IsNumber({}, { message: 'Lembur per jam harus berupa angka.' })
  @Min(0, { message: 'Lembur per jam tidak boleh negatif.' })
  @IsOptional()
  lemburPerJam?: number;

  @IsNumber({}, { message: 'Potongan BPJS harus berupa angka.' })
  @Min(0, { message: 'Potongan BPJS tidak boleh negatif.' })
  @IsOptional()
  potonganBpjs?: number;

  @IsNumber({}, { message: 'Potongan alpa harus berupa angka.' })
  @Min(0, { message: 'Potongan alpa tidak boleh negatif.' })
  @IsOptional()
  potonganAlpa?: number;

  @IsNumber({}, { message: 'Potongan lupa absen harus berupa angka.' })
  @Min(0, { message: 'Potongan lupa absen tidak boleh negatif.' })
  @IsOptional()
  potonganLupaAbsen?: number;

  @Transform(({ value }) => (value === '' ? null : value))
  @IsString()
  @IsOptional()
  siteId?: string | null;

  @IsArray({ message: 'Penempatan area harus berupa daftar ID.' })
  @IsString({ each: true })
  @IsOptional()
  multiSiteIds?: string[];

  @IsString()
  @IsOptional()
  avatarUrl?: string | null;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
