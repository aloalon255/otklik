import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AppProvider, useApp } from './context/AppContext'
import SplashPage from './pages/SplashPage'
import AuthPage from './pages/AuthPage'
import HomePage from './pages/HomePage'
import SettingsPage from './pages/SettingsPage'
import ManagePage from './pages/ManagePage'
import SupportPage from './pages/SupportPage'
import AppealsPage from './pages/AppealsPage'
import ShopPage from './pages/ShopPage'
import Layout from './components/Layout'
import Toast from './components/Toast'
import ConfirmModal from './components/ConfirmModal'
import AnnouncementModal from './components/AnnouncementModal'

function AppRoutes() {
  const { user, loading, activeRole } = useApp()
  if (loading) return <SplashPage />
  if (!user) return <AuthPage />
  const canManage = activeRole === 'moderator' || activeRole === 'admin' || activeRole === 'feedback'
  const canModerate = activeRole === 'moderator' || activeRole === 'admin'
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/appeals" element={canModerate ? <AppealsPage /> : <Navigate to="/" />} />
        <Route path="/manage" element={canManage ? <ManagePage /> : <Navigate to="/" />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  )
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toast />
        <ConfirmModal />
        <AnnouncementModal />
      </BrowserRouter>
    </AppProvider>
  )
}