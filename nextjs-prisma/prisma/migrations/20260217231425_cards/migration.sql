-- CreateTable
CREATE TABLE "OracleCard" (
    "oracleId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "oracleText" TEXT,
    "typeLine" TEXT NOT NULL,
    "cmc" DOUBLE PRECISION,
    "colors" TEXT[],
    "colorIdentity" TEXT[],
    "keywords" TEXT[],
    "legalities" JSONB NOT NULL,

    CONSTRAINT "OracleCard_pkey" PRIMARY KEY ("oracleId")
);

-- CreateTable
CREATE TABLE "Card" (
    "id" UUID NOT NULL,
    "oracleId" UUID NOT NULL,
    "setCode" TEXT NOT NULL,
    "setName" TEXT NOT NULL,
    "collectorNumber" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "releasedAt" TIMESTAMP(3),
    "manaCost" TEXT,
    "imageSmall" TEXT,
    "imageNormal" TEXT,
    "imageLarge" TEXT,
    "artist" TEXT,
    "borderColor" TEXT,
    "frame" TEXT,
    "fullArt" BOOLEAN,
    "textless" BOOLEAN,

    CONSTRAINT "Card_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ruling" (
    "id" TEXT NOT NULL,
    "oracleId" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "comment" TEXT NOT NULL,

    CONSTRAINT "Ruling_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OracleCard_name_idx" ON "OracleCard"("name");

-- CreateIndex
CREATE INDEX "Card_oracleId_idx" ON "Card"("oracleId");

-- CreateIndex
CREATE INDEX "Card_setCode_idx" ON "Card"("setCode");

-- CreateIndex
CREATE INDEX "Ruling_oracleId_idx" ON "Ruling"("oracleId");

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_oracleId_fkey" FOREIGN KEY ("oracleId") REFERENCES "OracleCard"("oracleId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ruling" ADD CONSTRAINT "Ruling_oracleId_fkey" FOREIGN KEY ("oracleId") REFERENCES "OracleCard"("oracleId") ON DELETE CASCADE ON UPDATE CASCADE;
