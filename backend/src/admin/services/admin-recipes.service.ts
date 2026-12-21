import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface CreateRecipeCollectionDto {
  title: string;
  description?: string;
  coverImage?: string;
  coverImageFit?: string;
  coverImagePosition?: string;
  price: number;
  discount?: number;
  discountType?: 'PERCENTAGE' | 'FIXED';
  discountEndDate?: Date;
  isInDevelopment?: boolean;
  order?: number;
}

export interface CreateRecipeDto {
  title: string;
  description?: string;
  coverImage?: string;
  coverImageFit?: string;
  coverImagePosition?: string;
  category: 'BREAKFAST' | 'MAIN_COURSE' | 'SNACK' | 'SALAD' | 'DESSERT' | 'SMOOTHIE';
  cookingTime?: number;
  ingredients: any;
  instructions?: string;
  benefits?: string;
  caloriesPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbsPer100g?: number;
  caloriesPerServing?: number;
  proteinPerServing?: number;
  fatPerServing?: number;
  carbsPerServing?: number;
  order?: number;
  isFree?: boolean;
  isNewYear?: boolean;
  isHidden?: boolean;
}

@Injectable()
export class AdminRecipesService {
  constructor(private prisma: PrismaService) {}

  async getCollections() {
    return this.prisma.recipeCollection.findMany({
      orderBy: { order: 'asc' },
      include: {
        _count: {
          select: { recipes: true },
        },
      },
    });
  }

  async getCollection(id: string) {
    return this.prisma.recipeCollection.findUnique({
      where: { id },
      include: {
        recipes: {
          orderBy: { order: 'asc' },
        },
      },
    });
  }

  // Приводим дату окончания скидки к Date (или null), если пришла строкой
  private normalizeDiscountEnd<T extends { discountEndDate?: any }>(data: T): T {
    if ('discountEndDate' in data) {
      data.discountEndDate = data.discountEndDate ? new Date(data.discountEndDate) : null;
    }
    return data;
  }

  async createCollection(data: CreateRecipeCollectionDto) {
    return this.prisma.recipeCollection.create({
      data: this.normalizeDiscountEnd({ ...data }),
    });
  }

  async updateCollection(id: string, data: Partial<CreateRecipeCollectionDto>) {
    return this.prisma.recipeCollection.update({
      where: { id },
      data: this.normalizeDiscountEnd({ ...data }),
    });
  }

  async deleteCollection(id: string) {
    // Защита от тихой потери доступов: если сборник кому-то выдан/куплен,
    // удаление каскадно снесёт все access-записи. Запрещаем — предлагаем
    // деактивацию (isActive=false) вместо удаления.
    const accessCount = await this.prisma.recipeCollectionAccess.count({
      where: { collectionId: id },
    });
    if (accessCount > 0) {
      throw new ConflictException(
        `Нельзя удалить сборник: у ${accessCount} пользователей есть доступ. Деактивируйте его (isActive=false) вместо удаления.`,
      );
    }
    await this.prisma.recipeCollection.delete({ where: { id } });
    return { success: true };
  }

  async createRecipe(collectionId: string, data: CreateRecipeDto) {
    return this.prisma.recipe.create({
      data: {
        ...data,
        // instructions необязателен для напитков (смузи) — подставляем пустую строку
        instructions: data.instructions ?? '',
        collectionId,
      },
    });
  }

  async updateRecipe(id: string, data: Partial<CreateRecipeDto>) {
    return this.prisma.recipe.update({
      where: { id },
      data,
    });
  }

  async deleteRecipe(id: string) {
    await this.prisma.recipe.delete({ where: { id } });
    return { success: true };
  }

  async reorderRecipes(collectionId: string, recipeIds: string[]) {
    await this.prisma.$transaction(
      recipeIds.map((id, index) =>
        this.prisma.recipe.update({
          where: { id },
          data: { order: index },
        }),
      ),
    );
    return { success: true };
  }
}
