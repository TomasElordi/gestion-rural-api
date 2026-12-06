import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import type {
  ForageRepository,
  PastureMeasurementData,
  SaveMeasurementData,
} from '../../domain/repositories/forage.repository';
import { DEFAULT_FORAGE_SETTINGS } from '../services/forage-balance.calculator';
import { CreateMeasurementUseCase } from './create-measurement.use-case';
import { SaveMeasurementBatchUseCase } from './save-measurement-batch.use-case';
import { UpdateMeasurementUseCase } from './update-measurement.use-case';

const FARM = 'farm-1';
const ORG = 'org-1';
const USER = 'user-1';

const measurement = (
  over: Partial<PastureMeasurementData> = {},
): PastureMeasurementData => ({
  id: 'm1',
  farmId: FARM,
  paddockId: 'p1',
  paddockName: 'Potrero 1',
  measuredAt: '2026-12-01',
  method: 'height',
  heightCm: 8,
  kgDmPerHa: 2000,
  photoUrl: null,
  notes: null,
  createdById: USER,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});

const saved = (_f: string, _u: string, d: SaveMeasurementData) =>
  measurement({ ...d, id: 'new' });

const buildRepo = () => ({
  farmBelongsToOrganization: jest.fn().mockResolvedValue(true),
  getSettings: jest.fn().mockResolvedValue({
    ...DEFAULT_FORAGE_SETTINGS,
    densityKgDmPerCm: 300,
  }),
  findPaddocks: jest
    .fn()
    .mockImplementation((_f: string, ids: string[]) =>
      ids
        .filter((id) => id !== 'otro-campo')
        .map((id) => ({ id, name: id, areaHa: 10 })),
    ),
  findMeasurement: jest.fn().mockResolvedValue(measurement()),
  findMeasurementByPaddockAndDate: jest.fn().mockResolvedValue(null),
  createMeasurement: jest.fn().mockImplementation(saved),
  upsertMeasurements: jest
    .fn()
    .mockImplementation((f: string, u: string, items: SaveMeasurementData[]) =>
      items.map((d) => saved(f, u, d)),
    ),
  updateMeasurement: jest
    .fn()
    .mockImplementation((_id: string, _f: string, d: SaveMeasurementData) =>
      measurement(d),
    ),
});

const asRepo = (repo: ReturnType<typeof buildRepo>) =>
  repo as unknown as ForageRepository;

describe('CreateMeasurementUseCase', () => {
  it('con altura calcula kg MS/ha con la densidad del campo', async () => {
    const repo = buildRepo();
    const result = await new CreateMeasurementUseCase(asRepo(repo)).execute(
      FARM,
      ORG,
      USER,
      {
        paddockId: 'p1',
        measuredAt: '2026-12-05',
        method: 'height',
        heightCm: 9,
      },
    );
    expect(result.kgDmPerHa).toBe(2700);
    expect(repo.createMeasurement).toHaveBeenCalledWith(FARM, USER, {
      paddockId: 'p1',
      measuredAt: '2026-12-05',
      method: 'height',
      heightCm: 9,
      kgDmPerHa: 2700,
      notes: undefined,
    });
  });

  it('con kg MS/ha directo descarta la altura', async () => {
    const repo = buildRepo();
    const result = await new CreateMeasurementUseCase(asRepo(repo)).execute(
      FARM,
      ORG,
      USER,
      {
        paddockId: 'p1',
        measuredAt: '2026-12-05',
        method: 'kg_dm',
        heightCm: 9,
        kgDmPerHa: 1800,
      },
    );
    expect(result).toMatchObject({ heightCm: null, kgDmPerHa: 1800 });
  });

  it('exige el valor que corresponde al método', async () => {
    const uc = new CreateMeasurementUseCase(asRepo(buildRepo()));
    await expect(
      uc.execute(FARM, ORG, USER, {
        paddockId: 'p1',
        measuredAt: '2026-12-05',
        method: 'height',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rechaza fechas futuras', async () => {
    const uc = new CreateMeasurementUseCase(asRepo(buildRepo()));
    await expect(
      uc.execute(FARM, ORG, USER, {
        paddockId: 'p1',
        measuredAt: '2099-01-01',
        method: 'kg_dm',
        kgDmPerHa: 2000,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rechaza un potrero de otro campo', async () => {
    const uc = new CreateMeasurementUseCase(asRepo(buildRepo()));
    await expect(
      uc.execute(FARM, ORG, USER, {
        paddockId: 'otro-campo',
        measuredAt: '2026-12-05',
        method: 'kg_dm',
        kgDmPerHa: 2000,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('no permite dos mediciones del mismo potrero el mismo día', async () => {
    const repo = buildRepo();
    repo.findMeasurementByPaddockAndDate.mockResolvedValue(measurement());
    await expect(
      new CreateMeasurementUseCase(asRepo(repo)).execute(FARM, ORG, USER, {
        paddockId: 'p1',
        measuredAt: '2026-12-01',
        method: 'kg_dm',
        kgDmPerHa: 2000,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rechaza un campo de otra organización', async () => {
    const repo = buildRepo();
    repo.farmBelongsToOrganization.mockResolvedValue(false);
    await expect(
      new CreateMeasurementUseCase(asRepo(repo)).execute(FARM, ORG, USER, {
        paddockId: 'p1',
        measuredAt: '2026-12-05',
        method: 'kg_dm',
        kgDmPerHa: 2000,
      }),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('SaveMeasurementBatchUseCase', () => {
  it('guarda la recorrida completa', async () => {
    const repo = buildRepo();
    const result = await new SaveMeasurementBatchUseCase(asRepo(repo)).execute(
      FARM,
      ORG,
      USER,
      [
        {
          paddockId: 'p1',
          measuredAt: '2026-12-05',
          method: 'height',
          heightCm: 10,
        },
        {
          paddockId: 'p2',
          measuredAt: '2026-12-05',
          method: 'height',
          heightCm: 6,
        },
      ],
    );
    expect(result.map((m) => m.kgDmPerHa)).toEqual([3000, 1800]);
  });

  it('rechaza un potrero repetido el mismo día', async () => {
    const uc = new SaveMeasurementBatchUseCase(asRepo(buildRepo()));
    const item = {
      paddockId: 'p1',
      measuredAt: '2026-12-05',
      method: 'height' as const,
      heightCm: 10,
    };
    await expect(uc.execute(FARM, ORG, USER, [item, item])).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('UpdateMeasurementUseCase', () => {
  it('cambiar solo la fecha conserva método, altura y kg guardados', async () => {
    const repo = buildRepo();
    const result = await new UpdateMeasurementUseCase(asRepo(repo)).execute(
      'm1',
      FARM,
      ORG,
      { measuredAt: '2026-12-02' },
    );
    // La densidad del campo ahora es 300, pero no se recalcula.
    expect(result).toMatchObject({
      measuredAt: '2026-12-02',
      method: 'height',
      heightCm: 8,
      kgDmPerHa: 2000,
    });
    expect(repo.getSettings).not.toHaveBeenCalled();
  });

  it('cambiar la altura recalcula con la densidad actual', async () => {
    const repo = buildRepo();
    const result = await new UpdateMeasurementUseCase(asRepo(repo)).execute(
      'm1',
      FARM,
      ORG,
      { heightCm: 10 },
    );
    expect(result).toMatchObject({ heightCm: 10, kgDmPerHa: 3000 });
  });

  it('pasar a kg MS/ha directo descarta la altura', async () => {
    const repo = buildRepo();
    const result = await new UpdateMeasurementUseCase(asRepo(repo)).execute(
      'm1',
      FARM,
      ORG,
      { method: 'kg_dm', kgDmPerHa: 2500 },
    );
    expect(result).toMatchObject({
      method: 'kg_dm',
      heightCm: null,
      kgDmPerHa: 2500,
    });
  });

  it('no puede chocar con otra medición del mismo potrero y día', async () => {
    const repo = buildRepo();
    repo.findMeasurementByPaddockAndDate.mockResolvedValue(
      measurement({ id: 'otra' }),
    );
    await expect(
      new UpdateMeasurementUseCase(asRepo(repo)).execute('m1', FARM, ORG, {
        measuredAt: '2026-12-03',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('404 si la medición no existe', async () => {
    const repo = buildRepo();
    repo.findMeasurement.mockResolvedValue(null);
    await expect(
      new UpdateMeasurementUseCase(asRepo(repo)).execute('x', FARM, ORG, {}),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('rangos', () => {
  it.each([
    [{ method: 'height' as const, heightCm: 250 }],
    [{ method: 'height' as const, heightCm: -1 }],
    [{ method: 'kg_dm' as const, kgDmPerHa: 20_000 }],
  ])('rechaza valores fuera de rango %o', async (values) => {
    const uc = new CreateMeasurementUseCase(asRepo(buildRepo()));
    await expect(
      uc.execute(FARM, ORG, USER, {
        paddockId: 'p1',
        measuredAt: '2026-12-05',
        ...values,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
