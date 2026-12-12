#!/bin/sh
set -e

echo "Applying Prisma 7 database migrations..."
npx prisma migrate deploy

echo "Seeding initial university data (safe if already seeded)..."
npm run db:seed

echo "Starting University Inventory Server on port 4000..."
exec npm run start