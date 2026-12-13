import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Profile from './pages/Profile';
import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';
import ContactMessages from './pages/ContactMessages';
import Dashboard from './pages/Dashboard';
import SiteContent from './pages/SiteContent';
import { ProtectedRoute, PublicOnlyRoute } from './compoents/layout/RouteGuards';
import { AuthProvider } from './compoents/layout/AuthContext';

const Routess = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/" element={<Login />} />
            <Route path="/login" element={<Login />} />
          </Route>

          <Route element={<ProtectedRoute/>}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/messages" element={<ContactMessages />} />
            <Route path="/content" element={<SiteContent />} />
          </Route>

          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default Routess;