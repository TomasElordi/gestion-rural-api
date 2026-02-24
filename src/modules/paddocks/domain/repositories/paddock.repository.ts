import { CreatePaddockDto } from '../../presentation/dto/create-paddock.dto';
import { UpdatePaddockDto } from '../../presentation/dto/update-paddock.dto';
import { PaddockBasicDto } from '../../presentation/dto/paddock-response.dto';

export abstract class PaddockRepository {
  abstract create(
    farmId: string,
    dto: CreatePaddockDto,
  ): Promise<PaddockBasicDto>;

  abstract findAllByFarmId(farmId: string): Promise<PaddockBasicDto[]>;

  abstract findById(
    id: string,
    farmId: string,
  ): Promise<PaddockBasicDto | null>;

  abstract update(
    id: string,
    farmId: string,
    dto: UpdatePaddockDto,
  ): Promise<PaddockBasicDto>;

  abstract delete(id: string, farmId: string): Promise<void>;
}
