import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { CHECKPOINT_CATEGORIES, CheckpointCategory } from '@patrol/types';

// Accepts standard 36-char UUIDs including deterministic seed UUIDs (e.g., 11111111-1111-...)
export const RELAXED_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CreateCheckpointDto {
  @Matches(RELAXED_UUID_REGEX, {
    message: 'Area / Site wajib dipilih dengan format ID yang valid',
  })
  @IsNotEmpty({ message: 'Area / Site wajib dipilih' })
  siteId!: string;

  @IsIn(CHECKPOINT_CATEGORIES, {
    message: 'Kategori divisi harus Security, Cleaning Service, atau Driver',
  })
  category!: CheckpointCategory;

  @IsString({ message: 'Nama checkpoint harus berupa teks' })
  @IsNotEmpty({ message: 'Nama checkpoint wajib diisi' })
  @MaxLength(100, { message: 'Nama checkpoint maksimal 100 karakter' })
  name!: string;

  @IsOptional()
  @IsString({ message: 'Detail lokasi harus berupa teks' })
  @MaxLength(150, { message: 'Detail lokasi maksimal 150 karakter' })
  locationDetail?: string;

  @IsOptional()
  @IsString({ message: 'Deskripsi tugas harus berupa teks' })
  @MaxLength(500, { message: 'Deskripsi tugas maksimal 500 karakter' })
  taskDescription?: string;

  @IsOptional()
  @IsString({ message: 'Kode QR harus berupa teks' })
  @MaxLength(128, { message: 'Kode QR maksimal 128 karakter' })
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Kode QR hanya boleh berisi huruf, angka, tanda hubung (-), atau garis bawah (_)',
  })
  qrCodeToken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  assetType?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
