import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('admin_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (username: string, password: string) =>
    api.post('/auth/admin/login', { username, password }),
}

export const adminUsersApi = {
  getUsers: (search?: string, status?: string, tgStatus?: string) =>
    api.get('/admin/users', { params: { search, status, tgStatus } }),
  createUser: (telegramId: string) =>
    api.post('/admin/users', { telegramId }),
  getUserAccess: (id: string) =>
    api.get(`/admin/users/${id}/access`),
  updateUserAccess: (id: string, workoutIds: string[], recipeIds: string[]) =>
    api.put(`/admin/users/${id}/access`, { workoutIds, recipeIds }),
  deleteUser: (id: string) =>
    api.delete(`/admin/users/${id}`),
}

export const adminWorkoutsApi = {
  getCollections: () => api.get('/admin/workouts/collections'),
  getCollection: (id: string) => api.get(`/admin/workouts/collections/${id}`),
  createCollection: (data: any) => api.post('/admin/workouts/collections', data),
  updateCollection: (id: string, data: any) => api.put(`/admin/workouts/collections/${id}`, data),
  deleteCollection: (id: string) => api.delete(`/admin/workouts/collections/${id}`),
  createWorkout: (collectionId: string, data: any) =>
    api.post(`/admin/workouts/collections/${collectionId}/workouts`, data),
  updateWorkout: (id: string, data: any) => api.put(`/admin/workouts/workouts/${id}`, data),
  deleteWorkout: (id: string) => api.delete(`/admin/workouts/workouts/${id}`),
  reorderWorkouts: (collectionId: string, workoutIds: string[]) =>
    api.put(`/admin/workouts/collections/${collectionId}/reorder`, { workoutIds }),
  // Sections API
  getSections: (collectionId: string) => api.get(`/admin/workout-collections/${collectionId}/sections`),
  createSection: (collectionId: string, data: any) =>
    api.post(`/admin/workout-collections/${collectionId}/sections`, data),
  updateSection: (collectionId: string, sectionId: string, data: any) =>
    api.put(`/admin/workout-collections/${collectionId}/sections/${sectionId}`, data),
  deleteSection: (collectionId: string, sectionId: string) =>
    api.delete(`/admin/workout-collections/${collectionId}/sections/${sectionId}`),
  createSectionItem: (collectionId: string, sectionId: string, data: any) =>
    api.post(`/admin/workout-collections/${collectionId}/sections/${sectionId}/items`, data),
  updateSectionItem: (collectionId: string, sectionId: string, itemId: string, data: any) =>
    api.put(`/admin/workout-collections/${collectionId}/sections/${sectionId}/items/${itemId}`, data),
  deleteSectionItem: (collectionId: string, sectionId: string, itemId: string) =>
    api.delete(`/admin/workout-collections/${collectionId}/sections/${sectionId}/items/${itemId}`),
}

// Подарки: одноразовые ссылки на сборник (оплата в боте или выданы вручную)
export const adminGiftsApi = {
  list: () => api.get('/admin/gifts'),
  create: (data: { collectionType: 'WORKOUT' | 'RECIPE'; collectionId: string; note?: string }) =>
    api.post('/admin/gifts', data),
  revoke: (id: string) => api.delete(`/admin/gifts/${id}`),
}

export const adminRecipesApi = {
  getCollections: () => api.get('/admin/recipes/collections'),
  getCollection: (id: string) => api.get(`/admin/recipes/collections/${id}`),
  createCollection: (data: any) => api.post('/admin/recipes/collections', data),
  updateCollection: (id: string, data: any) => api.put(`/admin/recipes/collections/${id}`, data),
  deleteCollection: (id: string) => api.delete(`/admin/recipes/collections/${id}`),
  createRecipe: (collectionId: string, data: any) =>
    api.post(`/admin/recipes/collections/${collectionId}/recipes`, data),
  updateRecipe: (id: string, data: any) => api.put(`/admin/recipes/recipes/${id}`, data),
  deleteRecipe: (id: string) => api.delete(`/admin/recipes/recipes/${id}`),
  reorderRecipes: (collectionId: string, recipeIds: string[]) =>
    api.put(`/admin/recipes/collections/${collectionId}/reorder`, { recipeIds }),
}

export const adminNewsApi = {
  getNews: () => api.get('/admin/news'),
  getNewsById: (id: string) => api.get(`/admin/news/${id}`),
  createNews: (data: any) => api.post('/admin/news', data),
  updateNews: (id: string, data: any) => api.put(`/admin/news/${id}`, data),
  deleteNews: (id: string) => api.delete(`/admin/news/${id}`),
}

export const adminBroadcastApi = {
  send: (data: {
    message: string
    imageUrl?: string
    buttonText?: string
    buttonUrl?: string
    test?: boolean
  }) => api.post('/admin/broadcast', data),
}

export const adminIngredientsApi = {
  getOverview: () => api.get('/admin/ingredients'),
  createGroup: (name: string) => api.post('/admin/ingredients/groups', { name }),
  renameGroup: (id: string, name: string) => api.put(`/admin/ingredients/groups/${id}`, { name }),
  deleteGroup: (id: string) => api.delete(`/admin/ingredients/groups/${id}`),
  assign: (groupId: string, aliases: string[]) =>
    api.post('/admin/ingredients/assign', { groupId, aliases }),
  unassign: (aliases: string[]) => api.post('/admin/ingredients/unassign', { aliases }),
}

export const adminClientsApi = {
  list: () => api.get('/admin/clients'),
  mark: (userId: string) => api.post('/admin/clients', { userId }),
  card: (id: string) => api.get(`/admin/clients/${id}`),
  archive: (id: string) => api.patch(`/admin/clients/${id}/archive`),
  // заметки тренера с датами
  addNote: (id: string, text: string) => api.post(`/admin/clients/${id}/note-list`, { text }),
  deleteNote: (id: string, noteId: string) => api.delete(`/admin/clients/${id}/note-list/${noteId}`),
  updateNotes: (id: string, notes: string) =>
    api.patch(`/admin/clients/${id}/notes`, { notes }),
  addMeasurement: (id: string, data: any) =>
    api.post(`/admin/clients/${id}/measurements`, data),
  deleteMeasurement: (id: string, measurementId: string) =>
    api.delete(`/admin/clients/${id}/measurements/${measurementId}`),
  photos: (id: string) => api.get(`/admin/clients/${id}/photos`),
  addPhoto: (id: string, file: File, angle: string, date?: string) => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('angle', angle)
    if (date) fd.append('date', date)
    return api.post(`/admin/clients/${id}/photos`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  deletePhoto: (id: string, photoId: string) =>
    api.delete(`/admin/clients/${id}/photos/${photoId}`),
  photoFileUrl: (id: string, photoId: string, thumb = false) =>
    `/admin/clients/${id}/photos/${photoId}/file${thumb ? '?thumb=1' : ''}`,
  // Имя, которое видит тренер (в Telegram бывает ник или смайлик); пустое — вернуть как в Telegram
  updateName: (id: string, name: string) =>
    api.patch(`/admin/clients/${id}/name`, { name }),
}

// Абонементы личных клиенток: оплаты, календарь, отметки
export const adminPassesApi = {
  overview: () => api.get('/admin/client-passes/overview'),
  get: (clientId: string) => api.get(`/admin/client-passes/${clientId}`),
  add: (
    clientId: string,
    data: {
      total: number
      amount: number
      paidAt: string
      startDate: string
      days: number[]
      time?: string
      freezes?: number
    },
  ) => api.post(`/admin/client-passes/${clientId}`, data),
  deletePass: (passId: string) => api.delete(`/admin/client-passes/pass/${passId}`),
  // kind: FROZEN — заморозка клиентки (тратится), GIFT — без списания, MISSED — пропуск, '' — снять отметку
  setMark: (clientId: string, date: string, kind: string) =>
    api.put(`/admin/client-passes/${clientId}/marks`, { date, kind }),
  // Выходные зала: день закрыт для всех клиенток
  addDayOff: (date: string, note?: string) => api.put('/admin/client-passes/days-off', { date, note }),
  removeDayOff: (date: string) => api.delete(`/admin/client-passes/days-off/${date}`),
}

export const uploadApi = {
  uploadImage: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/upload/image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
  },
}

export const analyticsApi = {
  getCollectionStats: () => 
    api.get('/analytics/collection-stats'),
  getRecipeStats: () => 
    api.get('/analytics/recipe-stats'),
  getContentStats: (type?: string) => 
    api.get('/analytics/content-stats', { params: { type } }),
  getOverallStats: () => 
    api.get('/analytics/overall'),
  getUserActivity: () =>
    api.get('/analytics/user-activity'),
  getUserViews: (userId: string) =>
    api.get('/analytics/user-views', { params: { userId } }),
  getPurchases: () =>
    api.get('/analytics/purchases'),
  getSales: (params: { from?: string; to?: string; collectionId?: string }) =>
    api.get('/analytics/sales', { params }),
  getEngagement: () => api.get('/analytics/engagement'),
  getBroadcasts: () => api.get('/analytics/broadcasts'),
  getAds: () => api.get('/analytics/ads'),
  getManualPayments: () =>
    api.get('/analytics/manual-payments'),
  createManualPayment: (data: {
    collectionId: string
    collectionType: 'WORKOUT_COLLECTION' | 'RECIPE_COLLECTION'
    amount: number
    telegramId?: string
    note?: string
    paidAt?: string
  }) => api.post('/analytics/manual-payments', data),
  deleteManualPayment: (id: string) =>
    api.delete(`/analytics/manual-payments/${id}`),
}

// Пропуск «посмотреть кабинет как клиентка» (только владелец, только чтение, 30 минут)
export const adminClientViewApi = {
  issue: (clientId: string) => api.post(`/admin/client-view/${clientId}`),
}

// Учётные записи панели (только владелец)
export const adminStaffApi = {
  list: () => api.get('/admin/staff'),
  create: (data: { username: string; password: string; role: 'ADMIN' | 'MODERATOR' }) =>
    api.post('/admin/staff', data),
  setPassword: (id: string, password: string) => api.patch(`/admin/staff/${id}/password`, { password }),
  setActive: (id: string, isActive: boolean) => api.patch(`/admin/staff/${id}/active`, { isActive }),
}
