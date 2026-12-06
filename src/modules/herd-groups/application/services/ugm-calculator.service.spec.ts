import { ConfigService } from '@nestjs/config';
import { Decimal } from '@prisma/client/runtime/client';
import { UgmCalculatorService } from './ugm-calculator.service';

const buildService = (env: Record<string, unknown> = {}) =>
  new UgmCalculatorService(new ConfigService(env));

describe('UgmCalculatorService', () => {
  it('uses 450 kg per UGM by default', () => {
    const service = buildService();
    expect(service.getUgmKgEquivalence()).toBe(450);
    expect(service.calculateUgm(450).toNumber()).toBe(1);
    expect(service.calculateUgm(9000).toNumber()).toBe(20);
  });

  it('respects UGM_KG_EQUIVALENCE from config', () => {
    const service = buildService({ UGM_KG_EQUIVALENCE: 500 });
    expect(service.getUgmKgEquivalence()).toBe(500);
    expect(service.calculateUgm(1000).toNumber()).toBe(2);
  });

  it('rounds to 4 decimal places', () => {
    const service = buildService();
    // 100 / 450 = 0.2222...
    expect(service.calculateUgm(100).toString()).toBe('0.2222');
  });

  it('accepts a Prisma Decimal as input', () => {
    const service = buildService();
    const result = service.calculateUgm(new Decimal('675'));
    expect(result).toBeInstanceOf(Decimal);
    expect(result.toNumber()).toBe(1.5);
  });

  it('returns 0 for a weight of 0', () => {
    expect(buildService().calculateUgm(0).toNumber()).toBe(0);
  });

  it('rejects negative weights', () => {
    expect(() => buildService().calculateUgm(-1)).toThrow(
      'Live weight cannot be negative',
    );
  });
});
