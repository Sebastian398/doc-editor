-- AlterTable
ALTER TABLE `room` ADD COLUMN `deletedAt` DATETIME(3) NULL,
    ADD COLUMN `deletedById` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `Room_deletedAt_idx` ON `Room`(`deletedAt`);
