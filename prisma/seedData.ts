import type { PrismaClient } from '@prisma/client';

export async function seed(prisma: PrismaClient): Promise<void> {
  await prisma.collectionAccount.createMany({
    data: [
      { bank: 'A', balance: 1_000_000_000n },
      { bank: 'B', balance: 1_000_000_000n },
      { bank: 'C', balance: 0n },
    ],
    skipDuplicates: true,
  });
  await prisma.cvu.createMany({
    data: [
      {
        bank: 'C', cvu: '0009999000000000000017', alias: 'clara.demo', pspCode: '9999',
        ownerName: 'Clara Demo', cuit: '20234567897', personType: 'F',
      },
      {
        bank: 'C', cvu: '0009999000000000000024', alias: 'martin.demo', pspCode: '9999',
        ownerName: 'Martin Demo', cuit: '27234567891', personType: 'F',
      },
      {
        bank: 'C', cvu: '0009999000000000000031', alias: 'demo.orchard', pspCode: '9999',
        ownerName: 'Demo Orchard SA', cuit: '30712345671', personType: 'J',
      },
      {
        bank: 'C', cvu: '0009999000000000000048', alias: 'demo.harbor', pspCode: '9999',
        ownerName: 'Demo Harbor SRL', cuit: '30723456785', personType: 'J',
      },
    ],
    skipDuplicates: true,
  });
}
