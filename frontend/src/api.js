import axios from "axios";

export const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "http://localhost:8080",
  withCredentials: true,
});

export const dashboardUrl = process.env.REACT_APP_DASHBOARD_URL || "http://localhost:3001";
