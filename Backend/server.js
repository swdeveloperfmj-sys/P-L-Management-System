import 'dotenv/config';
import app from './src/app.js';
import { connectDatabase } from './src/config/database.js';

const port = Number(process.env.PORT || 5000);
try {
  await connectDatabase();
  app.listen(port, () => console.log(`P&L API listening on port ${port}`));
} catch (error) {
  console.error(`Database connection failed: ${error.message}`);
  process.exit(1);
}
