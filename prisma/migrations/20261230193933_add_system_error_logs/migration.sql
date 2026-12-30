-- CreateTable
CREATE TABLE `SystemErrorLog` (
    `id` VARCHAR(191) NOT NULL,
    `module` VARCHAR(191) NOT NULL,
    `operation` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `severity` VARCHAR(191) NOT NULL DEFAULT 'ERROR',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `SystemErrorLog_createdAt_idx`(`createdAt`),
    INDEX `SystemErrorLog_module_idx`(`module`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
