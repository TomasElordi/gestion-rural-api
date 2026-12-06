import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import type {
  RainfallRepository,
  RainGaugeData,
  RainRecordData,
} from '../../domain/repositories/rainfall.repository';
import { CreateRainRecordUseCase } from './create-rain-record.use-case';
import { UpdateRainRecordUseCase } from './update-rain-record.use-case';
import { DEFAULT_GAUGE_NAME } from './rain-record-rules';

const gauge = (overrides: Partial<RainGaugeData> = {}): RainGaugeData => ({
  id: 'g1',
  farmId: 'farm-1',
  name: DEFAULT_GAUGE_NAME,
  latitude: null,
  longitude: null,
  isDefault: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const record = (overrides: Partial<RainRecordData> = {}): RainRecordData => ({
  id: 'r1',
  farmId: 'farm-1',
  rainGaugeId: 'g1',
  rainGaugeName: DEFAULT_GAUGE_NAME,
  date: '2026-12-01',
  mm: 10,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const buildRepo = () => ({
  farmBelongsToOrganization: jest.fn().mockResolvedValue(true),
  findGauge: jest.fn().mockResolvedValue(null),
  findDefaultGauge: jest.fn().mockResolvedValue(null),
  createGauge: jest
    .fn()
    .mockImplementation((_f: string, d: Partial<RainGaugeData>) =>
      gauge({ ...d, id: 'new' }),
    ),
  findRecord: jest.fn().mockResolvedValue(null),
  findRecordByGaugeAndDate: jest.fn().mockResolvedValue(null),
  createRecord: jest
    .fn()
    .mockImplementation((_f: string, d: Partial<RainRecordData>) => record(d)),
  updateRecord: jest
    .fn()
    .mockImplementation((id: string, _f: string, d: Partial<RainRecordData>) =>
      record({ id, ...d }),
    ),
});
const asRepo = (r: ReturnType<typeof buildRepo>) =>
  r as unknown as RainfallRepository;

describe('CreateRainRecordUseCase', () => {
  it('crea el pluviómetro principal si el campo no tiene', async () => {
    const repo = buildRepo();
    await new CreateRainRecordUseCase(asRepo(repo)).execute('farm-1', 'org-1', {
      date: '2026-12-01',
      mm: 12,
    });
    expect(repo.createGauge).toHaveBeenCalledWith('farm-1', {
      name: DEFAULT_GAUGE_NAME,
      isDefault: true,
    });
    expect(repo.createRecord).toHaveBeenCalledWith(
      'farm-1',
      expect.objectContaining({ rainGaugeId: 'new', mm: 12 }),
    );
  });

  it('usa el principal existente', async () => {
    const repo = buildRepo();
    repo.findDefaultGauge.mockResolvedValue(gauge());
    await new CreateRainRecordUseCase(asRepo(repo)).execute('farm-1', 'org-1', {
      date: '2026-12-01',
      mm: 5,
    });
    expect(repo.createGauge).not.toHaveBeenCalled();
    const [, created] = repo.createRecord.mock.calls[0] as [
      string,
      Partial<RainRecordData>,
    ];
    expect(created.rainGaugeId).toBe('g1');
  });

  it('rechaza un pluviómetro de otro campo', async () => {
    const repo = buildRepo();
    await expect(
      new CreateRainRecordUseCase(asRepo(repo)).execute('farm-1', 'org-1', {
        rainGaugeId: 'otro',
        date: '2026-12-01',
        mm: 5,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechaza el mismo día dos veces en el mismo pluviómetro', async () => {
    const repo = buildRepo();
    repo.findDefaultGauge.mockResolvedValue(gauge());
    repo.findRecordByGaugeAndDate.mockResolvedValue(record());
    await expect(
      new CreateRainRecordUseCase(asRepo(repo)).execute('farm-1', 'org-1', {
        date: '2026-12-01',
        mm: 5,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza fechas futuras o inválidas', async () => {
    const uc = new CreateRainRecordUseCase(asRepo(buildRepo()));
    await expect(
      uc.execute('farm-1', 'org-1', { date: '2999-01-01', mm: 5 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      uc.execute('farm-1', 'org-1', { date: '2026-02-30', mm: 5 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('no deja cargar en un campo de otra organización', async () => {
    const repo = buildRepo();
    repo.farmBelongsToOrganization.mockResolvedValue(false);
    await expect(
      new CreateRainRecordUseCase(asRepo(repo)).execute('farm-1', 'org-2', {
        date: '2026-12-01',
        mm: 5,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('UpdateRainRecordUseCase', () => {
  it('permite editar los mm del mismo registro', async () => {
    const repo = buildRepo();
    repo.findRecord.mockResolvedValue(record());
    repo.findRecordByGaugeAndDate.mockResolvedValue(record());
    const out = await new UpdateRainRecordUseCase(asRepo(repo)).execute(
      'r1',
      'farm-1',
      'org-1',
      { mm: 22 },
    );
    expect(out.mm).toBe(22);
  });

  it('rechaza mover la fecha a un día ya cargado', async () => {
    const repo = buildRepo();
    repo.findRecord.mockResolvedValue(record());
    repo.findRecordByGaugeAndDate.mockResolvedValue(record({ id: 'r2' }));
    await expect(
      new UpdateRainRecordUseCase(asRepo(repo)).execute(
        'r1',
        'farm-1',
        'org-1',
        {
          date: '2026-12-02',
        },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
