import { Module } from "@nestjs/common";
import { ConstructorController } from "./constructor.controller";
import { ConstructorService } from "./constructor.service";
import { PrismaModule } from "../../lib/prisma.module";

@Module({
  imports: [PrismaModule],
  controllers: [ConstructorController],
  providers: [ConstructorService],
  exports: [ConstructorService],
})
export class ConstructorModule {}
