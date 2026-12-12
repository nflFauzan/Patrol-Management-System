import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CHECKPOINT_CATEGORIES, CheckpointCategory } from '@patrol/types';
import { RELAXED_UUID_REGEX } from './create-checkpoint.dto';

export class UpdateCheckpointDto {
  @IsOptional()
  @Matches(RELAXED_UUID_REGEX, {
    message: 'Area / Site harus memiliki format ID yang valid',
  })
  siteId?: string;

  @IsOptional()
  @IsIn(CHECKPOINT_CATEGORIES, {
    message: 'Kategori divisi harus Security, Cleaning Service, atau Driver',
  })
  category?: CheckpointCategory;

  @IsOptional()
  @IsString({ message: 'Nama checkpoint harus berupa teks' })
  @MinLength(1, { message: 'Nama checkpoint tidak boleh kosong' })
  @MaxLength(100, { message: 'Nama checkpoint maksimal 100 karakter' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'Detail lokasi harus berupa teks' })
  @MaxLength(150, { message: 'Detail lokasi maksimal 150 karakter' })
  locationDetail?: string;

  @IsOptional()
  @IsString({ message: 'Deskripsi tugas harus berupa teks' })
  @MaxLength(500, { message: 'Deskripsi tugas maksimal 500 karakter' })
  taskDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  assetType?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
