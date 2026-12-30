import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const result = await prisma.credential.updateMany({
  data: { failedAttempts: 0, lockedUntil: null },
});
console.log(JSON.stringify({ unlocked: result.count }));
await prisma.$disconnect();
