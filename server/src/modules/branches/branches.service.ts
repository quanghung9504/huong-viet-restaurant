import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { logger } from '../../lib/logger.js';

export class BranchesService {
  async getAllBranches() {
    try {
      const branches = await prisma.branch.findMany({
        where: { isActive: true },
        include: { areas: true },
      });
      if (branches.length > 0) return branches;
    } catch (err: any) {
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
      if (rest) return rest;
    } catch (err: any) {
      logger.warn('Prisma get restaurant fallback: ' + err.message);
    }
    return inMemoryDB.restaurant;
  }
}

export const branchesService = new BranchesService();
