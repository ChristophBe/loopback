import { Route, Routes } from 'react-router'

import { RequireAuth } from './RequireAuth'
import { Home } from './pages/Home'
import { AuthCallback, Course, Device, Login, NotFound, Profile } from './pages/Placeholder'

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<Home />} />
        <Route path="/device" element={<Device />} />
        <Route path="/course/:id" element={<Course />} />
        <Route path="/profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
