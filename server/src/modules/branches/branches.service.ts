import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { logger } from '../../lib/logger.js';

export class BranchesService {
  async getAllBranches() {
    try {
      const branches = await prisma.branch.findMany({
        where: { isActive: true },
        include: { areas: true },
      });
      if (isPersistentDatabaseRequired() || branches.length > 0) return branches;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getAllBranches failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get branches fallback: ' + err.message);
    }
    return inMemoryDB.branches.map((b) => ({
      ...b,
      areas: inMemoryDB.areas.filter((a) => a.branchId === b.id),
    }));
  }

  async getRestaurantInfo() {
    try {
      const rest = await prisma.restaurant.findFirst();
      if (isPersistentDatabaseRequired() || rest) return rest;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getRestaurantInfo failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get restaurant fallback: ' + err.message);
    }
    return inMemoryDB.restaurant;
  }
}

export const branchesService = new BranchesService();
