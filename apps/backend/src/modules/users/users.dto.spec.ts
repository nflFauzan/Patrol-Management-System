import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Division, SecurityRank, UserRole } from '@patrol/types';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

async function validateDto<T extends object>(cls: new () => T, payload: Record<string, any>) {
  const instance = plainToInstance(cls, payload, { enableImplicitConversion: true });
  return validate(instance);
}

describe('Users DTO Validation (CreateUserDto & UpdateUserDto)', () => {
  describe('CreateUserDto', () => {
    const validBase = {
      username: 'budi.satpam_01',
      password: 'Password123',
      fullName: 'Budi Santoso',
      email: 'budi@perusahaan.co.id',
      phone: '081234567890',
      role: UserRole.SECURITY_OFFICER,
      division: Division.SECURITY,
      securityRank: SecurityRank.ANGGOTA,
      workingHoursPerDay: 8,
      gajiPokok: 4500000,
      tunjangan: 500000,
      lemburPerJam: 30000,
      potonganBpjs: 100000,
      potonganAlpa: 150000,
      potonganLupaAbsen: 50000,
      multiSiteIds: ['11111111-1111-1111-1111-111111111111'],
    };

    it('should accept valid create payload including HRD_PAYROLL role', async () => {
      const errors = await validateDto(CreateUserDto, {
        ...validBase,
        role: UserRole.HRD_PAYROLL,
        division: Division.STAFF,
      });
      expect(errors).toHaveLength(0);
    });

    it('should reject username with spaces, invalid symbols, or length < 3', async () => {
      for (const badUsername of ['ab', 'budi santoso', 'budi@test', 'a'.repeat(33)]) {
        const errors = await validateDto(CreateUserDto, {
          ...validBase,
          username: badUsername,
        });
        expect(errors.some((e) => e.property === 'username')).toBe(true);
      }
    });

    it('should reject password shorter than 8 characters', async () => {
      const errors = await validateDto(CreateUserDto, {
        ...validBase,
        password: '1234567',
      });
      expect(errors.some((e) => e.property === 'password')).toBe(true);
    });

    it('should reject invalid email format when provided, but allow empty string / undefined', async () => {
      const badErrors = await validateDto(CreateUserDto, {
        ...validBase,
        email: 'not-an-email',
      });
      expect(badErrors.some((e) => e.property === 'email')).toBe(true);

      const emptyErrors = await validateDto(CreateUserDto, {
        ...validBase,
        email: '',
      });
      expect(emptyErrors).toHaveLength(0);
    });

    it('should reject invalid phone format when provided, but allow empty string', async () => {
      const badErrors = await validateDto(CreateUserDto, {
        ...validBase,
        phone: 'abc-12',
      });
      expect(badErrors.some((e) => e.property === 'phone')).toBe(true);

      const emptyErrors = await validateDto(CreateUserDto, {
        ...validBase,
        phone: '',
      });
      expect(emptyErrors).toHaveLength(0);
    });

    it('should reject workingHoursPerDay outside 1..24', async () => {
      for (const badHours of [0, -2, 25, 8.5]) {
        const errors = await validateDto(CreateUserDto, {
          ...validBase,
          workingHoursPerDay: badHours,
        });
        expect(errors.some((e) => e.property === 'workingHoursPerDay')).toBe(true);
      }
    });

    it('should reject negative values (< 0) on all salary & deduction components', async () => {
      for (const field of [
        'gajiPokok',
        'tunjangan',
        'lemburPerJam',
        'potonganBpjs',
        'potonganAlpa',
        'potonganLupaAbsen',
      ]) {
        const errors = await validateDto(CreateUserDto, {
          ...validBase,
          [field]: -100,
        });
        expect(errors.some((e) => e.property === field)).toBe(true);
      }
    });
  });

  describe('UpdateUserDto', () => {
    it('should allow empty password string "" on update by transforming it to undefined', async () => {
      const errors = await validateDto(UpdateUserDto, {
        fullName: 'Budi Santoso Updated',
        password: '',
      });
      expect(errors).toHaveLength(0);
    });

    it('should reject non-empty password shorter than 8 characters', async () => {
      const errors = await validateDto(UpdateUserDto, {
        password: 'short',
      });
      expect(errors.some((e) => e.property === 'password')).toBe(true);
    });

    it('should reject negative salary or workingHoursPerDay > 24 on update', async () => {
      const errors = await validateDto(UpdateUserDto, {
        gajiPokok: -1,
        workingHoursPerDay: 30,
      });
      expect(errors.some((e) => e.property === 'gajiPokok')).toBe(true);
      expect(errors.some((e) => e.property === 'workingHoursPerDay')).toBe(true);
    });
  });
});
