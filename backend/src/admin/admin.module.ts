import { Module } from '@nestjs/common';
import { AdminUsersController } from './controllers/admin-users.controller';
import { AdminWorkoutsController } from './controllers/admin-workouts.controller';
import { AdminRecipesController } from './controllers/admin-recipes.controller';
import { AdminNewsController } from './controllers/admin-news.controller';
import { AdminWorkoutSectionsController } from './controllers/admin-workout-sections.controller';
import { AdminBroadcastController } from './controllers/admin-broadcast.controller';
import { AdminIngredientsController } from './controllers/admin-ingredients.controller';
import { AdminStaffController } from './controllers/admin-staff.controller';
import { AdminUsersService } from './services/admin-users.service';
import { AdminWorkoutsService } from './services/admin-workouts.service';
import { AdminRecipesService } from './services/admin-recipes.service';
import { AdminNewsService } from './services/admin-news.service';
import { AdminWorkoutSectionsService } from './services/admin-workout-sections.service';
import { AdminBroadcastService } from './services/admin-broadcast.service';
import { AdminIngredientsService } from './services/admin-ingredients.service';

@Module({
  controllers: [
    AdminUsersController,
    AdminWorkoutsController,
    AdminRecipesController,
    AdminNewsController,
    AdminWorkoutSectionsController,
    AdminBroadcastController,
    AdminIngredientsController,
    AdminStaffController,
  ],
  providers: [
    AdminUsersService,
    AdminWorkoutsService,
    AdminRecipesService,
    AdminNewsService,
    AdminWorkoutSectionsService,
    AdminBroadcastService,
    AdminIngredientsService,
  ],
})
export class AdminModule {}
