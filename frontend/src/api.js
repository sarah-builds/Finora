import axios from "axios";

export const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:8080"),
  withCredentials: true,
  timeout: 20000,
});

export { dashboardUrl } from "./navigation";
