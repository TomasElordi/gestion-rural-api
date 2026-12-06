import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../prisma/prisma.service';

/**
 * E2E mínimo: levanta el AppModule real (guards, pipes, rutas) sin base de datos.
 * PrismaService se reemplaza por un mock, así que estos tests no tocan Postgres.
 */
describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'e2e-access-secret';
    process.env.JWT_REFRESH_SECRET ??= 'e2e-refresh-secret';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rechaza rutas protegidas sin token (401)', () => {
    return request(app.getHttpServer()).get('/farms').expect(401);
  });

  it('rechaza un token inválido (401)', () => {
    return request(app.getHttpServer())
      .get('/farms')
      .set('Authorization', 'Bearer no-es-un-jwt')
      .expect(401);
  });

  it('valida el body de /auth/login (400)', () => {
    return request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'no-es-email', password: '123' })
      .expect(400);
  });
});
