import { ArrayMinSize, IsArray } from 'class-validator';

export class BulkImportCheckpointsDto {
  @IsArray({ message: 'Data import harus berupa array' })
  @ArrayMinSize(1, { message: 'Minimal 1 baris data checkpoint untuk diimport' })
  items!: Record<string, any>[];
}
