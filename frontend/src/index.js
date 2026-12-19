import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/design-tokens.css';
import './index.css';
// import App from './App';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import HomePage from './landing_page/home/HomePage';
import AuthPage from './landing_page/auth/AuthPage';
import HowItWorks from './landing_page/HowItWorks';
import AboutPage from './landing_page/about/AboutPage';
import PricingPage from './landing_page/pricing/PricingPage';
import SupportPage from './landing_page/support/SupportPage';
import ProductsPage from './landing_page/products/ProductsPage';
import Navbar from './landing_page/Navbar';
import Footer from './landing_page/Footer';
import NotFound from './landing_page/NotFound';
import ErrorBoundary from './ErrorBoundary';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
 <ErrorBoundary>
 <BrowserRouter>
 <Navbar/>
  <Routes>
    <Route path="/" element={<HomePage/>}/>
    <Route path="/signup" element={<AuthPage mode="register"/>}/>
    <Route path="/login" element={<AuthPage mode="login"/>}/>
    <Route path="/about" element={<AboutPage/>}/>
    <Route path="/product" element={<ProductsPage/>}/>
    <Route path="/how-it-works" element={<HowItWorks/>}/>
    <Route path="/pricing" element={<PricingPage/>}/>
    <Route path="/support" element={<SupportPage/>}/>
    <Route path="*" element={<NotFound/>}/>

  </Routes>
  <Footer/>
 </BrowserRouter>
 </ErrorBoundary>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals

