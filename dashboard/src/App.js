import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material/styles";
import finoraTheme from "./theme/finoraTheme";
import { AuthProvider } from "./auth/AuthContext";
import Home from "./components/Home";
import ErrorBoundary from "./components/ErrorBoundary";

export default function App() {
  return <ErrorBoundary><ThemeProvider theme={finoraTheme}><BrowserRouter basename={process.env.NODE_ENV === "production" ? "/app" : undefined}>
    <AuthProvider><Routes><Route path="/*" element={<Home />} /></Routes></AuthProvider>
  </BrowserRouter></ThemeProvider></ErrorBoundary>;
}
