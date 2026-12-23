import { Routes, Route } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { HomePage } from '@/pages/HomePage'
import { WorkoutsPage } from '@/pages/WorkoutsPage'
import { WorkoutCollectionPage } from '@/pages/WorkoutCollectionPage'
import { SectionItemPage } from '@/pages/SectionItemPage'
import { RecipesPage } from '@/pages/RecipesPage'
import { RecipeCollectionPage } from '@/pages/RecipeCollectionPage'
import { RecipeDetailPage } from '@/pages/RecipeDetailPage'
import { NewsDetailPage } from '@/pages/NewsDetailPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { ProgressPage } from '@/pages/ProgressPage'
import { CabinetPage } from '@/pages/CabinetPage'
import { ExerciseGuidePage } from '@/pages/ExerciseGuidePage'
import { ExerciseGroupPage } from '@/pages/ExerciseGroupPage'
import { ExerciseDetailPage } from '@/pages/ExerciseDetailPage'
import { CoursesPage, CourseDetailPage } from '@/pages/CoursePage'
import { GiftsPage, GiftOpenPage } from '@/pages/GiftsPage'

export const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="news/:id" element={<NewsDetailPage />} />
        <Route path="workouts" element={<WorkoutsPage />} />
        <Route path="workouts/:id" element={<WorkoutCollectionPage />} />
        <Route path="workouts/:id/section-item/:itemId" element={<SectionItemPage />} />
        <Route path="recipes" element={<RecipesPage />} />
        <Route path="recipes/:id" element={<RecipeCollectionPage />} />
        <Route path="recipes/:collectionId/recipe/:recipeId" element={<RecipeDetailPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="profile/:section" element={<ProfilePage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="progress/:section" element={<ProgressPage />} />
        <Route path="gifts" element={<GiftsPage />} />
        <Route path="gift/:code" element={<GiftOpenPage />} />
        <Route path="cabinet" element={<CabinetPage />} />
        <Route path="cabinet/payments" element={<CabinetPage />} />
        <Route path="course" element={<CoursesPage />} />
        <Route path="course/:id" element={<CourseDetailPage />} />
        <Route path="guide" element={<ExerciseGuidePage />} />
        <Route path="guide/:groupId" element={<ExerciseGroupPage />} />
        <Route path="guide/:groupId/:exerciseId" element={<ExerciseDetailPage />} />
      </Route>
    </Routes>
  )
}
