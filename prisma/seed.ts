import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

try {
  await prisma.collectionAccount.createMany({
    data: [
      { bank: 'A', balance: 1_000_000_000n },
      { bank: 'B', balance: 1_000_000_000n },
    ],
    skipDuplicates: true,
  });
} finally {
  await prisma.$disconnect();
}
