import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'

// split so that visitors never download the admin code, and admin pages skip three.js
const Viewer = lazy(() => import('./pages/Viewer'))
const Upload = lazy(() => import('./pages/Upload'))
const Admin = lazy(() => import('./pages/Admin'))

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/upload" element={<Upload />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Viewer />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
