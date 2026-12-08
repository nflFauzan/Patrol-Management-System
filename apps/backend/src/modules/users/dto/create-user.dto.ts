import {
  IsString,
  IsNotEmpty,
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

export class CreateUserDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @IsNotEmpty({ message: 'Username wajib diisi.' })
  @Matches(/^[a-z0-9._-]{3,32}$/, {
    message: 'Username harus 3-32 karakter huruf kecil, angka, titik, garis bawah, atau tanda hubung tanpa spasi.',
  })
  username!: string;

  @IsString()
  @IsNotEmpty({ message: 'Password wajib diisi.' })
  @MinLength(8, { message: 'Password minimal 8 karakter.' })
  password!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Nama lengkap wajib diisi.' })
  @MinLength(3, { message: 'Nama lengkap minimal 3 karakter.' })
  @MaxLength(150, { message: 'Nama lengkap maksimal 150 karakter.' })
  fullName!: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsEmail({}, { message: 'Format email tidak valid.' })
  email?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s()]{8,20}$/, {
    message: 'Nomor telepon harus 8-20 digit angka/simbol telepon yang valid.',
  })
  phone?: string;

  @IsEnum(UserRole, { message: 'Role akses tidak valid.' })
  role!: UserRole;

  @IsEnum(Division, { message: 'Divisi operasional tidak valid.' })
  division!: Division;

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

  @Transform(emptyToUndefined)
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
