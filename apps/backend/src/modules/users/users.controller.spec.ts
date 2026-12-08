import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { Division, UserRole, User } from '@patrol/types';

describe('UsersController (Field-Level Salary Privacy & Actor Propagation)', () => {
  let controller: UsersController;
  let usersServiceMock: jest.Mocked<Partial<UsersService>>;

  const sampleUserWithSalary: User = {
    id: 'usr-001',
    username: 'satpam_01',
    email: 'satpam@perusahaan.co.id',
    fullName: 'Satpam Satu',
    phone: '08123456789',
    role: UserRole.SECURITY_OFFICER,
    division: Division.SECURITY,
    gajiPokok: 4500000,
    tunjangan: 500000,
    lemburPerJam: 30000,
    potonganBpjs: 100000,
    potonganAlpa: 150000,
    potonganLupaAbsen: 50000,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const nonFinanceCaller = { id: 'adm-area-1', role: UserRole.ADMIN_AREA } as User;
  const hrdCaller = { id: 'hrd-1', role: UserRole.HRD_PAYROLL } as User;
  const superCaller = { id: 'super-1', role: UserRole.ADMIN_SUPER } as User;

  beforeEach(() => {
    usersServiceMock = {
      findAll: jest.fn().mockResolvedValue([{ ...sampleUserWithSalary }]),
      findById: jest.fn().mockResolvedValue({ ...sampleUserWithSalary }),
      create: jest.fn().mockResolvedValue({ ...sampleUserWithSalary }),
      update: jest.fn().mockResolvedValue({ ...sampleUserWithSalary }),
      verifyAndDeleteUser: jest.fn().mockResolvedValue({ success: true, message: 'ok' }),
    };

    controller = new UsersController(usersServiceMock as any);
  });

  it('should strip salary fields on getAll and getById for non-finance callers', async () => {
    const list = await controller.getAll(nonFinanceCaller);
    expect((list[0] as any).gajiPokok).toBeUndefined();
    expect((list[0] as any).tunjangan).toBeUndefined();

    const single = await controller.getById('usr-001', nonFinanceCaller);
    expect((single as any).gajiPokok).toBeUndefined();
    expect((single as any).potonganBpjs).toBeUndefined();
  });

  it('should preserve salary fields on getAll and getById for HRD_PAYROLL and ADMIN_SUPER', async () => {
    const hrdList = await controller.getAll(hrdCaller);
    expect(hrdList[0].gajiPokok).toBe(4500000);

    const superSingle = await controller.getById('usr-001', superCaller);
    expect(superSingle.gajiPokok).toBe(4500000);
  });

  it('should strip salary fields from create/update payload AND response when caller is non-finance', async () => {
    const createRes = await (controller as any).create(
      {
        username: 'satpam_01',
        password: 'Password123',
        fullName: 'Satpam Satu',
        role: UserRole.SECURITY_OFFICER,
        division: Division.SECURITY,
        gajiPokok: 9999999,
        tunjangan: 888888,
        multiSiteIds: ['site-1'],
      },
      nonFinanceCaller,
      { ip: '10.1.1.1' },
    );

    const passedCreateDto = (usersServiceMock.create as jest.Mock).mock.calls[0][0];
    expect(passedCreateDto.gajiPokok).toBeUndefined();
    expect(passedCreateDto.tunjangan).toBeUndefined();
    expect((usersServiceMock.create as jest.Mock).mock.calls[0][1]).toEqual({
      id: 'adm-area-1',
      ip: '10.1.1.1',
    });
    expect((createRes as any).gajiPokok).toBeUndefined();

    const updateRes = await (controller as any).update(
      'usr-001',
      { fullName: 'Updated', gajiPokok: 7777777 },
      nonFinanceCaller,
      { ip: '10.1.1.2' },
    );
    const passedUpdateDto = (usersServiceMock.update as jest.Mock).mock.calls[0][1];
    expect(passedUpdateDto.gajiPokok).toBeUndefined();
    expect((updateRes as any).gajiPokok).toBeUndefined();
  });

  it('should preserve salary fields on create/update when caller is HRD_PAYROLL', async () => {
    const updateRes = await (controller as any).update(
      'usr-001',
      { gajiPokok: 5500000 },
      hrdCaller,
      { ip: '10.1.1.3' },
    );

    const passedUpdateDto = (usersServiceMock.update as jest.Mock).mock.calls[0][1];
    expect(passedUpdateDto.gajiPokok).toBe(5500000);
    expect(updateRes.gajiPokok).toBe(4500000);
  });

  it('should always use authenticated caller.id on verifyAndDelete (ignoring spoofed body.adminId)', async () => {
    await controller.verifyAndDelete(
      { user: { id: 'real-admin-1' }, ip: '127.0.0.1' },
      { targetUserId: 'usr-001', passwordConfirm: 'secret', adminId: 'spoofed-admin' },
    );

    expect(usersServiceMock.verifyAndDeleteUser).toHaveBeenCalledWith(
      {
        adminId: 'real-admin-1',
        targetUserId: 'usr-001',
        passwordConfirm: 'secret',
      },
      { id: 'real-admin-1', ip: '127.0.0.1' },
    );
  });
});
