-- AlterTable
ALTER TABLE `document` ADD COLUMN `deletedAt` DATETIME(3) NULL,
    ADD COLUMN `deletedById` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `Document_deletedAt_idx` ON `Document`(`deletedAt`);
