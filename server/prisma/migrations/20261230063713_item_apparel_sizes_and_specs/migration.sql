-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "brandOrMaterial" TEXT,
ADD COLUMN     "color" TEXT,
ADD COLUMN     "isApparel" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sizeOptions" TEXT,
ADD COLUMN     "specifications" TEXT;

-- AlterTable
ALTER TABLE "RequestLine" ADD COLUMN     "requestedColor" TEXT,
ADD COLUMN     "requestedSize" TEXT;
