import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'

import { RequireAuth } from './RequireAuth'
import { Dashboard } from './pages/Dashboard'
import { CoursePage } from './pages/CoursePage'
import { Profile } from './pages/Profile'
import { PracticePage } from './pages/PracticePage'
import { PracticeSet } from './pages/PracticeSet'
import { AuthCallback, Device, Login, NotFound } from './pages/Placeholder'

const ComponentsPage = import.meta.env.DEV
  ? lazy(() => import('./ComponentsPage').then((m) => ({ default: m.ComponentsPage })))
  : undefined

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/device" element={<Device />} />
        <Route path="/course/:id" element={<CoursePage />} />
        <Route path="/practice" element={<PracticePage />} />
        <Route path="/practice/quiz/:id" element={<PracticeSet type="quiz" />} />
        <Route path="/practice/flashcards/:id" element={<PracticeSet type="flashcard" />} />
        <Route path="/profile" element={<Profile />} />
      </Route>
      {ComponentsPage && (
        <Route
          path="/dev/components"
          element={
            <Suspense fallback={null}>
              <ComponentsPage />
            </Suspense>
          }
        />
      )}
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
