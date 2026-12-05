import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'

import { RequireAuth } from './RequireAuth'
import { Shell } from './Shell'
import { Dashboard } from './pages/Dashboard'
import { CoursePage } from './pages/CoursePage'
import { Profile } from './pages/Profile'
import { PracticePage } from './pages/PracticePage'
import { PracticeSet } from './pages/PracticeSet'
import { ReviewPage } from './pages/ReviewPage'
import { NotFound } from './pages/Placeholder'
import { AuthCallback } from './pages/AuthCallback'
import { Device } from './pages/Device'
import { Login } from './pages/Login'

const ComponentsPage = import.meta.env.DEV
  ? lazy(() => import('./ComponentsPage').then((m) => ({ default: m.ComponentsPage })))
  : undefined

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/auth/verify" element={<AuthCallback />} />
        <Route path="/login" element={<Login />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/device" element={<Device />} />
          <Route path="/course/:id" element={<CoursePage />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route path="/practice/quiz/:id" element={<PracticeSet type="quiz" />} />
          <Route path="/practice/flashcards/:id" element={<PracticeSet type="flashcard" />} />
          <Route path="/review/:id" element={<ReviewPage />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<NotFound />} />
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
    </Routes>
  )
}
