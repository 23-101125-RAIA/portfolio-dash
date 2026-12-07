import React from 'react';
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Profile from './pages/Profile';
import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';
import ContactMessages from './pages/ContactMessages';
import Dashboard from './pages/Dashboard';
import SiteContent from './pages/SiteContent';






const Routess = () => {
  return (

    <BrowserRouter>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<Dashboard/>} />
          <Route path="/profile" element={<Profile />} />
       <Route path="/resetpassword" element={<ResetPassword/>} />
       <Route path="/messages" element={<ContactMessages/>} />
       <Route path="/content" element={<SiteContent/>} />
        </Routes>
    </BrowserRouter>
  );
};

export default Routess;