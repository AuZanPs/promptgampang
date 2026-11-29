import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import './index.css'
import { Layout } from './layout'
import { AuthProvider } from './lib/auth'
import { BrowsePage } from './pages/browse'
import { HomePage } from './pages/home'
import { LibraryPage } from './pages/library'
import { NotFoundPage, RouteError } from './pages/not-found'
import { ProductPage } from './pages/product'
import { SignInPage } from './pages/sign-in'

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'browse', element: <BrowsePage /> },
          { path: 'p/:slug', element: <ProductPage /> },
          { path: 'sign-in', element: <SignInPage /> },
          { path: 'library', element: <LibraryPage /> },
          {
            path: 'admin',
            // The back office is split out so buyers never download it.
            lazy: async () => {
              const { AdminPage } = await import('./pages/admin')
              return { Component: AdminPage }
            },
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
)
