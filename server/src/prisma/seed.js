const prisma = require('../config/db');
const { seedDatabase } = require('./seedData');

async function main() {
  console.log('Seeding SmartMart database...');
  const result = await seedDatabase({ resetDemoOnly: false });
  console.log('Seed result:', result);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
