import { createTheme } from "@mui/material/styles";

const finoraTheme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#17466F", dark: "#123A5D", contrastText: "#FFFFFF" },
    secondary: { main: "#79AFC3" },
    background: { default: "#F5F8FC", paper: "#FFFFFF" },
    text: { primary: "#122B46", secondary: "#61758B" },
    divider: "#DCE6F0",
    success: { main: "#16856A" },
    error: { main: "#D65D5D" },
    warning: { main: "#F0A47D" },
    info: { main: "#79AFC3" },
  },
  typography: {
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    h1: { fontSize: "1.75rem", fontWeight: 600, lineHeight: 1.3 },
    h2: { fontSize: "1.5rem", fontWeight: 600, lineHeight: 1.35 },
    h3: { fontSize: "1.25rem", fontWeight: 600, lineHeight: 1.4 },
    h4: { fontSize: "1.125rem", fontWeight: 600, lineHeight: 1.4 },
    h5: { fontSize: "1rem", fontWeight: 600, lineHeight: 1.45 },
    h6: { fontSize: "0.9375rem", fontWeight: 600, lineHeight: 1.45 },
    body1: { fontSize: "0.9375rem", lineHeight: 1.5 },
    body2: { fontSize: "0.8125rem", lineHeight: 1.5 },
    caption: { fontSize: "0.75rem", lineHeight: 1.4 },
    button: { fontWeight: 600, textTransform: "none" },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiButton: { styleOverrides: { root: { borderRadius: 6, minHeight: 40, boxShadow: "none" } } },
    MuiPaper: { styleOverrides: { root: { border: "1px solid #DCE6F0", boxShadow: "0 1px 3px rgb(18 43 70 / 6%)" } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 6 } } },
    MuiTableCell: { styleOverrides: { root: { borderColor: "#DCE6F0" }, head: { color: "#61758B", fontWeight: 600 } } },
  },
});

export default finoraTheme;
