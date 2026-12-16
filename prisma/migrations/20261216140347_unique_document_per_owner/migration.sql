/*
  Warnings:

  - A unique constraint covering the columns `[ownerId,name]` on the table `Document` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX `Document_ownerId_name_key` ON `Document`(`ownerId`, `name`);
