import axios from "axios";

export const frontendUrl = process.env.REACT_APP_FRONTEND_URL || "http://localhost:3000";
export const loginUrl = `${frontendUrl.replace(/\/$/, "")}/login`;
export const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "http://localhost:8080",
  withCredentials: true,
});
